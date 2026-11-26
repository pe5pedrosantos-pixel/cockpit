import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";

const SESSION_COOKIE = "cockpit_session";
const SESSION_DAYS = 30;

export type Role = "admin" | "colaborador";
export interface Session {
  email: string;
  role: Role;
  name?: string;
}

/** Páginas que só o admin abre (o middleware também bloqueia). */
export const ADMIN_ONLY_PATHS = ["/erp", "/integracoes", "/livro"];

function getSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET não configurado");
  return new TextEncoder().encode(secret);
}

function matchesAdmin(email: string, password: string) {
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword) return false;
  // comparação simples de tempo constante
  const a = `${email}|${password}`;
  const b = `${adminEmail.trim().toLowerCase()}|${adminPassword}`;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifyCredentials(
  rawEmail: string,
  password: string
): Promise<Session | null> {
  const email = rawEmail.trim().toLowerCase();
  if (matchesAdmin(email, password)) {
    return { email, role: "admin", name: "Pedro Santos" };
  }
  const [u] = await db.select().from(users).where(eq(users.email, email));
  if (!u || !u.isActive || !u.passwordHash) return null;
  if (!(await bcrypt.compare(password, u.passwordHash))) return null;
  return { email: u.email, role: u.role === "admin" ? "admin" : "colaborador", name: u.name };
}

export async function createSession(session: Session) {
  const token = await new SignJWT({ ...session })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(getSecret());

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
    path: "/",
  });
}

export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecret());
    const email = payload.email as string;
    // sessões antigas (antes da equipe) só existiam para o admin
    const role: Role = payload.role === "colaborador" ? "colaborador" : "admin";
    if (role === "admin") return { email, role, name: payload.name as string | undefined };
    // colaborador: confere no banco se continua ativo e com o mesmo papel
    const [u] = await db.select().from(users).where(eq(users.email, email));
    if (!u || !u.isActive) return null;
    return { email, role: u.role === "admin" ? "admin" : "colaborador", name: u.name };
  } catch {
    return null;
  }
}

export async function isAdmin() {
  return (await getSession())?.role === "admin";
}

export async function requireAdmin() {
  const session = await getSession();
  if (!session || session.role !== "admin") throw new Error("Sem permissão");
  return session;
}

export async function destroySession() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export { SESSION_COOKIE };
