// SQLite storage using Node's built-in driver (no native packages to install).
// Client and vehicle fields are stored as JSON so the field catalog can grow
// without database migrations.
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { norm, fullName } from "./mx";

export type Data = Record<string, string>;
export type User = { id: number; email: string; name: string };
export type Vehicle = { id: number; clientId: number; data: Data; updatedAt: string };
export type Client = { id: number; data: Data; vehicles: Vehicle[]; createdAt: string; updatedAt: string };
export type ClientRow = { id: number; data: Data; vehicleCount: number; updatedAt: string };

const g = globalThis as unknown as { __crmDb?: DatabaseSync };

function open(): DatabaseSync {
  const file = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "crm.db");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS api_tokens (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT UNIQUE NOT NULL,
      label TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_used_at TEXT
    );
    CREATE TABLE IF NOT EXISTS clients (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      data TEXT NOT NULL,
      search TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS clients_user ON clients(user_id);
    CREATE TABLE IF NOT EXISTS vehicles (
      id INTEGER PRIMARY KEY,
      client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS vehicles_client ON vehicles(client_id);
    CREATE TABLE IF NOT EXISTS imports (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      filename TEXT NOT NULL,
      sheet TEXT NOT NULL DEFAULT '',
      created_count INTEGER NOT NULL DEFAULT 0,
      updated_count INTEGER NOT NULL DEFAULT 0,
      vehicles_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  return db;
}

export function db(): DatabaseSync {
  if (!g.__crmDb) g.__crmDb = open();
  return g.__crmDb;
}

const parse = (s: unknown): Data => {
  try {
    return JSON.parse(String(s)) as Data;
  } catch {
    return {};
  }
};

function cleanData(data: Data): Data {
  const out: Data = {};
  for (const [k, v] of Object.entries(data)) {
    const s = String(v ?? "").trim();
    if (s) out[k] = s;
  }
  return out;
}

function searchText(d: Data) {
  return norm([fullName(d), d.rfc, d.curp, d.email, d.telefono].filter(Boolean).join(" "));
}

// ---------------------------------------------------------------- users
export function countUsers(): number {
  return Number((db().prepare("SELECT COUNT(*) AS n FROM users").get() as { n: number }).n);
}

export function registrationOpen() {
  return countUsers() === 0 || process.env.ALLOW_REGISTRATION === "true";
}

export function createUser(email: string, name: string, passwordHash: string): number {
  const r = db().prepare("INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)").run(email.toLowerCase(), name, passwordHash);
  return Number(r.lastInsertRowid);
}

export function findUserByEmail(email: string): (User & { passwordHash: string }) | null {
  const r = db().prepare("SELECT id, email, name, password_hash FROM users WHERE email = ?").get(email.toLowerCase()) as
    | { id: number; email: string; name: string; password_hash: string }
    | undefined;
  return r ? { id: r.id, email: r.email, name: r.name, passwordHash: r.password_hash } : null;
}

export function findUserById(id: number): User | null {
  const r = db().prepare("SELECT id, email, name FROM users WHERE id = ?").get(id) as User | undefined;
  return r ?? null;
}

// ---------------------------------------------------------------- API tokens (extension)
const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

export function createToken(userId: number, label: string): string {
  const token = "gnp_" + crypto.randomBytes(24).toString("base64url");
  db().prepare("INSERT INTO api_tokens (user_id, token_hash, label) VALUES (?, ?, ?)").run(userId, sha(token), label);
  return token;
}

export function listTokens(userId: number) {
  return db()
    .prepare("SELECT id, label, created_at, last_used_at FROM api_tokens WHERE user_id = ? ORDER BY id DESC")
    .all(userId) as { id: number; label: string; created_at: string; last_used_at: string | null }[];
}

export function revokeToken(userId: number, id: number) {
  db().prepare("DELETE FROM api_tokens WHERE user_id = ? AND id = ?").run(userId, id);
}

export function userByToken(token: string): User | null {
  const r = db()
    .prepare("SELECT t.id AS tid, u.id, u.email, u.name FROM api_tokens t JOIN users u ON u.id = t.user_id WHERE t.token_hash = ?")
    .get(sha(token)) as { tid: number; id: number; email: string; name: string } | undefined;
  if (!r) return null;
  db().prepare("UPDATE api_tokens SET last_used_at = datetime('now') WHERE id = ?").run(r.tid);
  return { id: r.id, email: r.email, name: r.name };
}

// ---------------------------------------------------------------- clients
export function listClients(userId: number, q = "", limit = 500): ClientRow[] {
  const terms = norm(q).split(" ").filter(Boolean);
  let sql = `SELECT c.id, c.data, c.updated_at, (SELECT COUNT(*) FROM vehicles v WHERE v.client_id = c.id) AS vc
             FROM clients c WHERE c.user_id = ?`;
  const args: (string | number)[] = [userId];
  for (const t of terms) {
    sql += " AND c.search LIKE ?";
    args.push(`%${t}%`);
  }
  sql += " ORDER BY c.updated_at DESC, c.id DESC LIMIT ?";
  args.push(limit);
  const rows = db().prepare(sql).all(...args) as { id: number; data: string; updated_at: string; vc: number }[];
  return rows.map((r) => ({ id: r.id, data: parse(r.data), vehicleCount: Number(r.vc), updatedAt: r.updated_at }));
}

export function countClients(userId: number): number {
  return Number((db().prepare("SELECT COUNT(*) AS n FROM clients WHERE user_id = ?").get(userId) as { n: number }).n);
}

export function getClient(userId: number, id: number): Client | null {
  const r = db().prepare("SELECT id, data, created_at, updated_at FROM clients WHERE user_id = ? AND id = ?").get(userId, id) as
    | { id: number; data: string; created_at: string; updated_at: string }
    | undefined;
  if (!r) return null;
  const vs = db().prepare("SELECT id, client_id, data, updated_at FROM vehicles WHERE client_id = ? ORDER BY id").all(r.id) as {
    id: number; client_id: number; data: string; updated_at: string;
  }[];
  return {
    id: r.id,
    data: parse(r.data),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    vehicles: vs.map((v) => ({ id: v.id, clientId: v.client_id, data: parse(v.data), updatedAt: v.updated_at })),
  };
}

export function createClient(userId: number, data: Data): number {
  const d = cleanData(data);
  const r = db().prepare("INSERT INTO clients (user_id, data, search) VALUES (?, ?, ?)").run(userId, JSON.stringify(d), searchText(d));
  return Number(r.lastInsertRowid);
}

export function updateClient(userId: number, id: number, data: Data) {
  const d = cleanData(data);
  db()
    .prepare("UPDATE clients SET data = ?, search = ?, updated_at = datetime('now') WHERE user_id = ? AND id = ?")
    .run(JSON.stringify(d), searchText(d), userId, id);
}

export function deleteClient(userId: number, id: number) {
  db().prepare("DELETE FROM clients WHERE user_id = ? AND id = ?").run(userId, id);
}

/** Looks for an existing client that is the same person (RFC, CURP, email, or exact full name). */
export function findMatchingClient(userId: number, d: Data): Client | null {
  const rows = db().prepare("SELECT id, data FROM clients WHERE user_id = ?").all(userId) as { id: number; data: string }[];
  const name = norm(fullName(d));
  const keys: [string, string | undefined][] = [
    ["rfc", d.rfc?.toUpperCase()],
    ["curp", d.curp?.toUpperCase()],
    ["email", d.email?.toLowerCase()],
  ];
  for (const r of rows) {
    const e = parse(r.data);
    for (const [k, v] of keys) {
      if (v && e[k] && (k === "email" ? e[k].toLowerCase() : e[k].toUpperCase()) === v) return getClient(userId, r.id);
    }
  }
  if (name.split(" ").length >= 2) {
    for (const r of rows) if (norm(fullName(parse(r.data))) === name) return getClient(userId, r.id);
  }
  return null;
}

// ---------------------------------------------------------------- vehicles
function ownsClient(userId: number, clientId: number) {
  return !!db().prepare("SELECT 1 FROM clients WHERE user_id = ? AND id = ?").get(userId, clientId);
}

function touchClient(clientId: number) {
  db().prepare("UPDATE clients SET updated_at = datetime('now') WHERE id = ?").run(clientId);
}

export function addVehicle(userId: number, clientId: number, data: Data): number | null {
  if (!ownsClient(userId, clientId)) return null;
  const r = db().prepare("INSERT INTO vehicles (client_id, data) VALUES (?, ?)").run(clientId, JSON.stringify(cleanData(data)));
  touchClient(clientId);
  return Number(r.lastInsertRowid);
}

export function updateVehicle(userId: number, vehicleId: number, data: Data) {
  const v = db().prepare("SELECT client_id FROM vehicles WHERE id = ?").get(vehicleId) as { client_id: number } | undefined;
  if (!v || !ownsClient(userId, v.client_id)) return;
  db().prepare("UPDATE vehicles SET data = ?, updated_at = datetime('now') WHERE id = ?").run(JSON.stringify(cleanData(data)), vehicleId);
  touchClient(v.client_id);
}

export function deleteVehicle(userId: number, vehicleId: number) {
  const v = db().prepare("SELECT client_id FROM vehicles WHERE id = ?").get(vehicleId) as { client_id: number } | undefined;
  if (!v || !ownsClient(userId, v.client_id)) return;
  db().prepare("DELETE FROM vehicles WHERE id = ?").run(vehicleId);
  touchClient(v.client_id);
}

// ---------------------------------------------------------------- imports
export function recordImport(userId: number, filename: string, sheet: string, created: number, updated: number, vehicles: number) {
  db()
    .prepare("INSERT INTO imports (user_id, filename, sheet, created_count, updated_count, vehicles_count) VALUES (?, ?, ?, ?, ?, ?)")
    .run(userId, filename, sheet, created, updated, vehicles);
}

export function listImports(userId: number) {
  return db()
    .prepare("SELECT id, filename, sheet, created_count, updated_count, vehicles_count, created_at FROM imports WHERE user_id = ? ORDER BY id DESC LIMIT 20")
    .all(userId) as { id: number; filename: string; sheet: string; created_count: number; updated_count: number; vehicles_count: number; created_at: string }[];
}

/** Runs fn inside a transaction. */
export function tx<T>(fn: () => T): T {
  const d = db();
  d.exec("BEGIN");
  try {
    const r = fn();
    d.exec("COMMIT");
    return r;
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
}
