import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/** Conversa com o Resend (API HTTP). Cada marca usa a própria conta. */

const BASE = () => process.env.RESEND_API_URL?.replace(/\/$/, "") || "https://api.resend.com";

export class EnvioError extends Error {
  constructor(
    mensagem: string,
    readonly codigo: string,
    readonly status: number
  ) {
    super(mensagem);
  }
  /** Rede, tempo esgotado ou erro do lado deles: vale tentar de novo com a mesma chave de lote. */
  get passageiro() {
    return this.status === 0 || this.status >= 500 || (this.status === 429 && !this.cota) || this.codigo === "concurrent_idempotent_requests";
  }
  get cota() {
    return /quota/.test(this.codigo);
  }
}

const FRASES: Record<string, string> = {
  restricted_api_key: "Essa chave só envia. Crie outra no Resend com permissão Full access.",
  missing_api_key: "O Resend não recebeu a chave.",
  invalid_api_key: "O Resend recusou a chave. Confira se copiou inteira.",
  daily_quota_exceeded: "O limite diário do Resend acabou. Continue amanhã ou mude de plano.",
  monthly_quota_exceeded: "O limite mensal do Resend acabou.",
  rate_limit_exceeded: "O Resend pediu para ir mais devagar.",
};

async function chamar<T>(chave: string, metodo: string, caminho: string, corpo?: unknown, headers?: Record<string, string>): Promise<T> {
  let r: Response;
  try {
    r = await fetch(BASE() + caminho, {
      method: metodo,
      headers: { authorization: `Bearer ${chave}`, "content-type": "application/json", "user-agent": "cockpit-pe5", ...headers },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new EnvioError("O Resend não respondeu.", "rede", 0);
  }
  const j = (await r.json().catch(() => null)) as Record<string, unknown> | null;
  if (!r.ok) {
    const codigo = String(j?.name ?? "");
    const original = String(j?.message ?? "").slice(0, 200);
    throw new EnvioError(FRASES[codigo] ?? (original ? `O Resend respondeu: ${original}` : `O Resend recusou (${r.status}).`), codigo, r.status);
  }
  return (j ?? {}) as T;
}

export interface Registro {
  record: string;
  name: string;
  type: string;
  value: string;
  status: string;
  ttl?: string;
  priority?: number;
}
export interface Dominio {
  id: string;
  name: string;
  status: string;
  records?: Registro[];
}

export const listarDominios = async (k: string) => (await chamar<{ data?: Dominio[] }>(k, "GET", "/domains?limit=100")).data ?? [];
export const verDominio = (k: string, id: string) => chamar<Dominio>(k, "GET", `/domains/${encodeURIComponent(id)}`);
export const conferirDominio = (k: string, id: string) => chamar<unknown>(k, "POST", `/domains/${encodeURIComponent(id)}/verify`);
export const criarDominio = (k: string, name: string) =>
  chamar<Dominio>(k, "POST", "/domains", {
    name,
    region: "sa-east-1",
    open_tracking: true,
    click_tracking: true,
    tracking_subdomain: "links",
  });

/** Dá para enviar? SPF e DKIM valendo bastam; o de cliques pode chegar depois. */
export function dominioEnvia(status: string | null, registros: Registro[] | null) {
  if (status === "verified") return true;
  const base = (registros ?? []).filter((r) => r.record === "SPF" || r.record === "DKIM");
  return base.length > 0 && base.every((r) => r.status === "verified");
}

export const EVENTOS = [
  "email.sent", "email.delivered", "email.bounced", "email.complained", "email.opened", "email.clicked", "email.failed", "email.suppressed",
];
export const criarWebhook = (k: string, endpoint: string) =>
  chamar<{ id: string; signing_secret: string }>(k, "POST", "/webhooks", { endpoint, events: EVENTOS });
export const apagarWebhook = (k: string, id: string) => chamar<unknown>(k, "DELETE", `/webhooks/${encodeURIComponent(id)}`);

export interface Mensagem {
  from: string;
  to: string[];
  reply_to?: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
  tags?: { name: string; value: string }[];
  scheduled_at?: string;
}

export const enviarUm = (k: string, m: Mensagem, chaveUnica: string) =>
  chamar<{ id: string }>(k, "POST", "/emails", m, { "idempotency-key": chaveUnica });

/** Até 100 por chamada. Endereço ruim não derruba os outros: volta em `errors`. */
export const enviarLote = (k: string, ms: Mensagem[], chaveUnica: string) =>
  chamar<{ data: { id: string }[]; errors?: { index: number; message: string }[] }>(k, "POST", "/emails/batch", ms, {
    "idempotency-key": chaveUnica,
    "x-batch-validation": "permissive",
  });

export const cancelarEnvio = (k: string, id: string) => chamar<unknown>(k, "POST", `/emails/${encodeURIComponent(id)}/cancel`);

/** Assinatura do webhook (padrão Svix): HMAC-SHA256 de "id.horário.corpo". */
export function assinaturaVale(segredo: string, h: Headers, corpo: string, agora = Date.now()): boolean {
  const id = h.get("svix-id");
  const ts = h.get("svix-timestamp");
  const assinaturas = h.get("svix-signature");
  if (!id || !ts || !assinaturas || Math.abs(agora / 1000 - Number(ts)) > 300) return false;
  const certa = createHmac("sha256", Buffer.from(segredo.replace(/^whsec_/, ""), "base64")).update(`${id}.${ts}.${corpo}`).digest();
  return assinaturas.split(" ").some((s) => {
    const [v, b] = s.split(",");
    const dada = Buffer.from(b ?? "", "base64");
    return v === "v1" && dada.length === certa.length && timingSafeEqual(dada, certa);
  });
}
