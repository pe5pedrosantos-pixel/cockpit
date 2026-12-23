/** Regras da área do cliente. Puras: servem na tela e no servidor. Datas são "AAAA-MM-DD". */
import { z } from "zod";

/** O cliente só vê a peça que já passou pelo OK da equipe. */
export const STATUS_DO_CLIENTE = ["aprovacao", "ajuste", "aprovado", "publicado"] as const;

export const NOME_DO_STATUS: Record<string, string> = {
  aprovacao: "Esperando você",
  ajuste: "Em ajuste",
  aprovado: "Aprovada",
  publicado: "Publicada",
};

export const midiaSchema = z.object({
  url: z.string(),
  tipo: z.enum(["imagem", "video", "pdf", "arquivo"]).catch("arquivo"),
  nome: z.string().nullish(),
});
export type Midia = z.infer<typeof midiaSchema>;
export const lerMidias = (v: unknown): Midia[] => z.array(midiaSchema).safeParse(v).data ?? [];

export function tipoDaMidia(mime: string, nome: string): Midia["tipo"] {
  const m = mime.toLowerCase();
  if (m.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(nome)) return "imagem";
  if (m.startsWith("video/") || /\.(mp4|mov|webm|m4v)$/i.test(nome)) return "video";
  if (m === "application/pdf" || /\.pdf$/i.test(nome)) return "pdf";
  return "arquivo";
}

const textos = z.array(z.string()).catch([]);
export const marcaSchema = z.object({
  tagline: z.string().catch(""),
  descricao: z.string().catch(""),
  publico: z.string().catch(""),
  tom: z.string().catch(""),
  cores: z.array(z.object({ hex: z.string(), nome: z.string().catch(""), uso: z.string().catch("") })).catch([]),
  fontes: z.array(z.object({ nome: z.string(), uso: z.string().catch("") })).catch([]),
  pilares: textos,
  redes: textos,
  formatos: textos,
  segmentos: textos,
  links: z.record(z.string(), z.string()).catch({}),
  /** daqui para baixo é só da equipe: nunca vai para a tela do cliente */
  proibido: textos,
  ctas: textos,
  pendencias: textos,
  assinatura: z.string().catch(""),
});
export type Marca = z.infer<typeof marcaSchema>;
export const lerMarca = (v: unknown): Marca => marcaSchema.parse(v && typeof v === "object" ? v : {});

export type MarcaPublica = Omit<Marca, "descricao" | "segmentos" | "redes" | "formatos" | "proibido" | "ctas" | "pendencias" | "assinatura">;
export function marcaParaCliente(m: Marca): MarcaPublica {
  const { tagline, publico, tom, cores, fontes, pilares, links } = m;
  return { tagline, publico, tom, cores, fontes, pilares, links };
}

// ─── datas ────────────────────────────────────────────────────────────────
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const utc = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);

export const hojeSP = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);
export const diasEntre = (de: string, ate: string) => Math.round((utc(ate).getTime() - utc(de).getTime()) / 86_400_000);
export const diaMes = (iso: string) => iso.slice(0, 10).split("-").reverse().slice(0, 2).join("/");
export const diaSemana = (iso: string | null) => (iso ? `${SEMANA[utc(iso).getUTCDay()]}, ${diaMes(iso)}` : "sem data");
export const nomeMes = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]} de ${mes.slice(0, 4)}`;
export function somarMeses(mes: string, n: number) {
  const d = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}
/** Casas do mês, começando na segunda; null nas vazias. */
export function gradeDoMes(mes: string): (string | null)[] {
  const [a, m] = [Number(mes.slice(0, 4)), Number(mes.slice(5, 7))];
  const total = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const antes = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7;
  const g: (string | null)[] = [...Array<null>(antes).fill(null), ...Array.from({ length: total }, (_, i) => `${mes}-${String(i + 1).padStart(2, "0")}`)];
  while (g.length % 7) g.push(null);
  return g;
}
export const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export function prazo(data: string | null, hoje: string) {
  if (!data) return { texto: "Sem data", perto: false };
  const n = diasEntre(hoje, data);
  if (n < 0) return { texto: n === -1 ? "A data passou ontem" : `A data passou há ${-n} dias`, perto: true };
  if (n === 0) return { texto: "Sai hoje", perto: true };
  if (n === 1) return { texto: "Sai amanhã", perto: true };
  return { texto: `Sai em ${n} dias`, perto: n <= 3 };
}
export const porData = <T extends { data: string | null; id: string }>(l: T[]) =>
  [...l].sort((a, b) => (a.data ?? "9999").localeCompare(b.data ?? "9999") || a.id.localeCompare(b.id));

export const primeiroNome = (n: string) => n.trim().split(/\s+/)[0] ?? "";
export const minutos = (s: number | null | undefined) => {
  const t = Math.max(0, Math.round(s ?? 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

// ─── cor do cliente ───────────────────────────────────────────────────────
function luz(hex: string) {
  const h = /^#[0-9a-f]{6}$/i.test(hex) ? hex : "#ffc43a";
  const c = [1, 3, 5].map((i) => {
    const x = parseInt(h.slice(i, i + 2), 16) / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
/** Tinta que se lê em cima da cor do cliente. */
export const tintaSobre = (hex: string) => (1.05 / (luz(hex) + 0.05) > (luz(hex) + 0.05) / 0.0575 ? "#ffffff" : "#15161a");
export const corValida = (hex: string) => (/^#[0-9a-f]{6}$/i.test(hex) ? hex : "#ffc43a");

// ─── áudio ────────────────────────────────────────────────────────────────
export const MAX_AUDIO_S = 180;
export const MAX_AUDIO_BYTES = 15 * 1024 * 1024;
export const TIPOS_DE_AUDIO = ["audio/webm", "audio/mp4", "audio/x-m4a", "audio/m4a", "audio/ogg", "audio/mpeg", "audio/wav", "audio/aac"];
export const TIPOS_DE_ARQUIVO = [
  "image/png", "image/jpeg", "image/webp", "image/gif", "image/heic", "image/svg+xml", "video/mp4", "video/quicktime", "application/pdf", "application/zip",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
];
export const MAX_ARQUIVO_BYTES = 200 * 1024 * 1024;

// ─── biblioteca ───────────────────────────────────────────────────────────
export const REDES = ["Instagram + LinkedIn", "Instagram", "LinkedIn", "YouTube"];
export const FORMATOS = ["Post (imagem)", "Carrossel 4:5", "Reels 9:16", "Stories 9:16", "Vídeo", "Artigo"];

/** O mesmo post tem vários endereços (/p/, /reel/, com parâmetros). A chave é o código dele. */
export function chaveDoLink(url: string) {
  const ig = url.match(/instagram\.com\/(?:[\w.]+\/)?(?:p|reel|tv)\/([\w-]+)/);
  if (ig) return `ig:${ig[1]}`;
  const li = url.match(/linkedin\.com\/.*?(\d{17,20})/);
  return li ? `li:${li[1]}` : url.replace(/[?#].*$/, "").replace(/\/$/, "");
}
export const redeDoLink = (url: string) => (/instagram\.com/.test(url) ? "instagram" : /linkedin\.com/.test(url) ? "linkedin" : null);
