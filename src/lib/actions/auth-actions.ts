"use server";

import { redirect } from "next/navigation";
import { createSession, destroySession, verifyCredentials } from "@/lib/auth";

export async function loginAction(
  _prev: { error?: string } | undefined,
  formData: FormData
) {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");

  const session = await verifyCredentials(email, password);
  if (!session) {
    return { error: "E-mail ou senha incorretos." };
  }
  await createSession(session);
  redirect("/");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}
