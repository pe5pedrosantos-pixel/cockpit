/**
 * Ponte com o PE5 Artes, a plataforma dos clientes. SOMENTE servidor.
 * A equipe aprova aqui no cockpit; o PE5 Artes mostra a arte ao cliente,
 * manda os avisos por e-mail e devolve a resposta dele.
 */
import "server-only";
import { z } from "zod";

const BASE = () => process.env.PE5_ARTES_URL?.trim().replace(/\/$/, "") || null;
const token = () => process.env.PE5_ARTES_TOKEN?.trim() || null;

export const isArtesConfigured = () => BASE() !== null && token() !== null;

export class ArtesError extends Error {}

const texto = z.string().nullish();

const midia = z.object({ url: z.string(), tipo: z.enum(["imagem", "video", "pdf", "arquivo"]).catch("arquivo"), nome: texto });

const entrega = z.object({
  id: z.string(),
  cliente_id: z.string(),
  titulo: z.string(),
  rede: texto,
  formato: texto,
  data_pub: texto,
  legenda: texto,
  cta: texto,
  status: z.string(),
  versao: z.object({ id: z.string(), n: z.coerce.number(), midias: z.array(midia) }).nullish(),
  aval: z.object({ por: texto, em: texto }).nullish(),
  decisao: z.object({ tipo: z.string(), por: texto, em: texto }).nullish(),
  comentarios: z
    .array(
      z.object({
        id: z.string(),
        texto: texto,
        gostei: texto,
        audio_url: texto,
        transcricao: texto,
        autor: texto,
        do_cliente: z.boolean(),
        criado_em: z.string(),
      })
    )
    .default([]),
  ultimo_aviso_em: texto,
});

const painel = z.object({
  clientes: z.array(z.object({ id: z.string(), nome: z.string(), cor: texto })),
  entregas: z.array(entrega),
});

export type Entrega = z.infer<typeof entrega>;
export type PainelArtes = z.infer<typeof painel>;

async function call(path: string, init?: { body: unknown }): Promise<unknown> {
  const base = BASE();
  const t = token();
  if (!base || !t) throw new ArtesError("O PE5 Artes ainda não está conectado.");
  let r: Response;
  try {
    r = await fetch(`${base}/api/public/cockpit${path}`, {
      method: init ? "POST" : "GET",
      headers: { authorization: `Bearer ${t}`, ...(init && { "content-type": "application/json" }) },
      body: init ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(init ? 60_000 : 15_000),
    });
  } catch {
    throw new ArtesError("O PE5 Artes não respondeu. Tente de novo em instantes.");
  }
  const json = (await r.json().catch(() => null)) as { erro?: string } | null;
  if (r.status === 401) throw new ArtesError("O PE5 Artes recusou a chave. Gere outra e atualize na Vercel.");
  if (!r.ok || !json) throw new ArtesError(json?.erro ?? "O PE5 Artes devolveu um erro. Tente de novo.");
  return json;
}

export async function getPainel(): Promise<PainelArtes> {
  const lido = painel.safeParse(await call("/entregas"));
  if (!lido.success) {
    console.error("[artes] resposta fora do combinado", lido.error.issues.slice(0, 3));
    throw new ArtesError("O PE5 Artes mudou o formato da resposta.");
  }
  return lido.data;
}

export interface Autor {
  autor_nome: string;
  autor_email: string;
}

export const decidir = (d: { entrega_id: string; versao_id: string; decisao: "aprovado" | "ajuste"; comentario: string } & Autor) =>
  call("/decidir", { body: d });

export const enviarArte = (
  d: {
    entrega_id?: string;
    cliente_id: string;
    titulo: string;
    rede: string;
    formato: string;
    data_pub: string;
    legenda: string;
    cta: string;
    arquivos: { url: string; nome: string; tipo: string }[];
  } & Autor
) => call("/entregas", { body: d });

export const registrarPublicacao = (d: { entrega_id: string; link: string } & Autor) => call("/publicada", { body: d });
