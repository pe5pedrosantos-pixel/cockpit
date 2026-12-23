import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

/**
 * Chaves das plataformas de envio, cifradas no banco (AES-256-GCM).
 * A chave do cofre vem do AUTH_SECRET: quem lê só o banco não abre nada.
 */
function chave() {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET não configurado");
  return Buffer.from(hkdfSync("sha256", s, "cockpit", "email-chaves-v1", 32));
}

export function guardar(texto: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chave(), iv);
  const dado = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), dado]).toString("base64");
}

/** null quando não abre (AUTH_SECRET trocado): a chave precisa ser colada de novo. */
export function abrir(cifrado: string | null): string | null {
  if (!cifrado) return null;
  try {
    const b = Buffer.from(cifrado, "base64");
    const d = createDecipheriv("aes-256-gcm", chave(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}
