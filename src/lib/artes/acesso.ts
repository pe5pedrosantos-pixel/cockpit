/**
 * Sessão do cliente. Não tem nada a ver com a da equipe: outro cookie e outra
 * chave de assinatura, para um acesso de cliente nunca valer no cockpit.
 */
import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { and, eq, gt, sql } from "drizzle-orm";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/db";
import { paClients, paPeople, type PaClient, type PaPerson } from "@/lib/db/schema";

const COOKIE = "pe5_cliente";
const DIAS = 30;
const MAX_ERROS = 8;

function chave() {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET não configurado");
  return createHmac("sha256", s).update("pe5-artes-cliente").digest();
}

export interface Cliente {
  pessoa: Pick<PaPerson, "id" | "name" | "email">;
  cliente: PaClient;
}

/** Quem está na área do cliente, conferido no banco a cada pedido. */
export const quemE = cache(async (): Promise<Cliente | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, chave(), { audience: "pe5-artes", algorithms: ["HS256"] });
    const [r] = await db
      .select({ p: paPeople, c: paClients })
      .from(paPeople)
      .innerJoin(paClients, eq(paClients.id, paPeople.clientId))
      .where(and(eq(paPeople.id, Number(payload.sub)), eq(paPeople.isActive, true), eq(paClients.isActive, true)));
    if (!r || r.p.sessionVersion !== payload.v) return null;
    return { pessoa: { id: r.p.id, name: r.p.name, email: r.p.email }, cliente: r.c };
  } catch {
    return null;
  }
});

export async function exigeCliente(): Promise<Cliente> {
  return (await quemE()) ?? redirect("/artes/entrar");
}

async function abrirSessao(p: PaPerson) {
  const token = await new SignJWT({ v: p.sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(p.id))
    .setAudience("pe5-artes")
    .setIssuedAt()
    .setExpirationTime(`${DIAS}d`)
    .sign(chave());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: DIAS * 86_400,
    path: "/",
  });
}

export async function fecharSessao() {
  (await cookies()).delete(COOKIE);
}

/** Senha de mentira, para o tempo de resposta não contar quem tem cadastro. */
const FALSA = "$2b$11$C6UzMDM.H6dfI/f/IKcEeO7ZCzZ5kS6z8s7b1c1Yq9Wm1xYwQe1aS";

export async function entrar(email: string, senha: string): Promise<string | null> {
  const errado = "E-mail ou senha incorretos.";
  const [p] = await db.select().from(paPeople).where(eq(paPeople.email, email.trim().toLowerCase()));
  if (p?.lockedUntil && p.lockedUntil > new Date()) return "Muitas tentativas. Espere 15 minutos ou crie uma senha nova.";
  const certo = await bcrypt.compare(senha, p?.passwordHash ?? FALSA);
  if (!p || !p.isActive || !p.passwordHash || !certo) {
    if (p)
      await db
        .update(paPeople)
        .set({
          failed: sql`case when ${paPeople.failed} + 1 >= ${MAX_ERROS} then 0 else ${paPeople.failed} + 1 end`,
          lockedUntil: sql`case when ${paPeople.failed} + 1 >= ${MAX_ERROS} then now() + interval '15 minutes' else null end`,
        })
        .where(eq(paPeople.id, p.id));
    return errado;
  }
  await db.update(paPeople).set({ failed: 0, lockedUntil: null, lastLoginAt: new Date() }).where(eq(paPeople.id, p.id));
  await abrirSessao(p);
  return null;
}

// ─── link para criar a senha ──────────────────────────────────────────────
const hash = (t: string) => createHash("sha256").update(t).digest("hex");

/** Troca o link de senha da pessoa. Só o resumo dele fica no banco. */
export async function novoLink(pessoaId: number, horas: number) {
  const token = randomBytes(32).toString("base64url");
  const expira = new Date(Date.now() + horas * 3_600_000);
  await db.update(paPeople).set({ linkHash: hash(token), linkExpiresAt: expira }).where(eq(paPeople.id, pessoaId));
  return { token, expira };
}

export async function pessoaDoLink(token: string) {
  if (!/^[\w-]{40,60}$/.test(token)) return null;
  const [r] = await db
    .select({ p: paPeople, c: paClients })
    .from(paPeople)
    .innerJoin(paClients, eq(paClients.id, paPeople.clientId))
    .where(and(eq(paPeople.linkHash, hash(token)), gt(paPeople.linkExpiresAt, new Date()), eq(paPeople.isActive, true), eq(paClients.isActive, true)));
  return r ?? null;
}

/** Cria a senha, gasta o link e derruba as sessões antigas. */
export async function criarSenha(token: string, senha: string): Promise<boolean> {
  const quem = await pessoaDoLink(token);
  if (!quem) return false;
  const passwordHash = await bcrypt.hash(senha, 11);
  const [p] = await db
    .update(paPeople)
    .set({ passwordHash, linkHash: null, linkExpiresAt: null, failed: 0, lockedUntil: null, sessionVersion: sql`${paPeople.sessionVersion} + 1`, lastLoginAt: new Date() })
    .where(and(eq(paPeople.id, quem.p.id), eq(paPeople.linkHash, hash(token))))
    .returning();
  if (!p) return false;
  await abrirSessao(p);
  return true;
}
