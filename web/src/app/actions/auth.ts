"use server";

import { redirect } from "next/navigation";
import { createUser, findUserByEmail, registrationOpen } from "@/lib/db";
import { endSession, hashPassword, startSession, verifyPassword } from "@/lib/auth";

export type FormState = { error?: string } | undefined;

export async function login(_prev: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const user = findUserByEmail(email);
  if (!user || !verifyPassword(password, user.passwordHash)) return { error: "Correo o contraseña incorrectos." };
  await startSession(user.id);
  redirect("/clientes");
}

export async function register(_prev: FormState, form: FormData): Promise<FormState> {
  if (!registrationOpen()) return { error: "El registro está cerrado. Pide acceso al administrador." };
  const name = String(form.get("name") ?? "").trim();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!name || !email) return { error: "Escribe tu nombre y correo." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "El correo no es válido." };
  if (password.length < 8) return { error: "La contraseña debe tener al menos 8 caracteres." };
  if (findUserByEmail(email)) return { error: "Ya existe una cuenta con ese correo." };
  const id = createUser(email, name, hashPassword(password));
  await startSession(id);
  redirect("/clientes");
}

export async function logout() {
  await endSession();
  redirect("/login");
}
