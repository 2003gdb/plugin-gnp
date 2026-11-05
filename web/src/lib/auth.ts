import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { findUserById, userByToken, type User } from "./db";

export const SESSION_COOKIE = "crm_session";
const SESSION_DAYS = 30;

let cachedSecret: Uint8Array | null = null;
function secret(): Uint8Array {
  if (cachedSecret) return cachedSecret;
  let s = process.env.SESSION_SECRET;
  if (!s) {
    // Local use: create a secret once and keep it next to the database.
    const file = path.join(process.cwd(), "data", "session-secret");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (fs.existsSync(file)) s = fs.readFileSync(file, "utf8").trim();
    else {
      s = crypto.randomBytes(32).toString("hex");
      fs.writeFileSync(file, s, { mode: 0o600 });
    }
  }
  cachedSecret = new TextEncoder().encode(s);
  return cachedSecret;
}

// ---------------------------------------------------------------- passwords (scrypt, built into Node)
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, saltHex, hashHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, "hex"), expected.length);
  return crypto.timingSafeEqual(expected, actual);
}

// ---------------------------------------------------------------- sessions
export async function startSession(userId: number) {
  const token = await new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secret());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "true",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function endSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function getCurrentUser(): Promise<User | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const uid = Number(payload.uid);
    return Number.isFinite(uid) ? findUserById(uid) : null;
  } catch {
    return null;
  }
}

export async function requireUser(): Promise<User> {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  return u;
}

/** For the extension API: "Authorization: Bearer gnp_..." */
export function userFromRequest(req: Request): User | null {
  const h = req.headers.get("authorization") ?? "";
  const m = h.match(/^Bearer\s+(\S+)$/i);
  return m ? userByToken(m[1]) : null;
}
