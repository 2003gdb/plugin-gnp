"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createToken, revokeToken } from "@/lib/db";

export async function createTokenAction(_prev: { token?: string } | undefined, form: FormData) {
  const user = await requireUser();
  const label = String(form.get("label") ?? "").trim() || "Mi computadora";
  const token = createToken(user.id, label);
  revalidatePath("/extension");
  return { token };
}

export async function revokeTokenAction(id: number) {
  const user = await requireUser();
  revokeToken(user.id, id);
  revalidatePath("/extension");
}
