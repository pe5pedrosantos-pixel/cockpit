"use server";

import { createHash, randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { createSession, requireAdmin } from "@/lib/auth";

const INVITE_DAYS = 7;

const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

async function baseUrl() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}`;
}

/** Gera um link de acesso novo (vale para primeiro acesso e para trocar a senha). */
async function issueInvite(userId: number) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000);
  await db
    .update(users)
    .set({ inviteTokenHash: hashToken(token), inviteExpiresAt: expires })
    .where(and(eq(users.id, userId), eq(users.role, "colaborador")));
  return `${await baseUrl()}/convite/${token}`;
}

type Result = { ok: boolean; message: string; link?: string };

const memberSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(200),
  jobTitle: z.string().trim().max(120).optional().nullable(),
});

export async function addMember(formData: FormData): Promise<Result> {
  await requireAdmin();
  const parsed = memberSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    jobTitle: formData.get("jobTitle") || null,
  });
  if (!parsed.success) return { ok: false, message: "Confira nome e e-mail." };
  if (parsed.data.email === (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase()) {
    return { ok: false, message: "Esse e-mail já é o do admin." };
  }
  const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, parsed.data.email));
  if (exists) return { ok: false, message: "Esse e-mail já está na equipe." };

  const [u] = await db
    .insert(users)
    .values({ ...parsed.data, role: "colaborador", isActive: true })
    .returning({ id: users.id });
  const link = await issueInvite(u.id);
  revalidatePath("/cadastros");
  return { ok: true, message: "Pessoa cadastrada. Envie o link de acesso para ela.", link };
}

export async function regenerateInvite(userId: number): Promise<Result> {
  await requireAdmin();
  const link = await issueInvite(userId);
  revalidatePath("/cadastros");
  return { ok: true, message: "Link novo gerado. O anterior deixou de valer.", link };
}

export async function setMemberActive(userId: number, active: boolean) {
  await requireAdmin();
  await db
    .update(users)
    .set(active ? { isActive: true } : { isActive: false, inviteTokenHash: null, inviteExpiresAt: null })
    .where(and(eq(users.id, userId), eq(users.role, "colaborador")));
  revalidatePath("/cadastros");
}

/** Usado pela página pública /convite/[token]. */
export async function findInvite(token: string) {
  if (!token || token.length < 20) return null;
  const [u] = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(
      and(
        eq(users.inviteTokenHash, hashToken(token)),
        eq(users.isActive, true),
        eq(users.role, "colaborador"),
        gt(users.inviteExpiresAt, new Date())
      )
    );
  return u ?? null;
}

export async function acceptInvite(
  token: string,
  _prev: { error?: string } | undefined,
  formData: FormData
) {
  const u = await findInvite(token);
  if (!u) return { error: "Este link expirou ou já foi usado. Peça um novo." };
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 10) return { error: "Use pelo menos 10 caracteres." };
  if (password !== confirm) return { error: "As duas senhas não são iguais." };

  const [full] = await db.select().from(users).where(eq(users.id, u.id));
  await db
    .update(users)
    .set({ passwordHash: await bcrypt.hash(password, 12), inviteTokenHash: null, inviteExpiresAt: null })
    .where(eq(users.id, u.id));
  await createSession({
    email: full.email,
    role: full.role === "admin" ? "admin" : "colaborador",
    name: full.name,
  });
  redirect("/");
}
