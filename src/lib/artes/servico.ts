/**
 * PE5 Artes no banco do cockpit. SOMENTE servidor.
 * A equipe aprova no cockpit; o cliente vê a arte na área dele e responde ali.
 * Toda função do cliente recebe `quem` da sessão e filtra pelo cliente dela.
 */
import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { paClients, paComments, paFiles, paKnowledge, paNotices, paPieces, paVersions, type PaFile, type PaVersion } from "@/lib/db/schema";
import type { Cliente } from "./acesso";
import { diasEntre, hojeSP, lerMarca, lerMidias, primeiroNome, tipoDaMidia, type Marca, type Midia, type STATUS_DO_CLIENTE } from "./regras";

export class ArtesError extends Error {}

export interface Autor {
  autor_nome: string;
  autor_email: string;
}

/** A migração 0010 já rodou? Antes dela as telas explicam, em vez de quebrar. */
export async function artesPronto(): Promise<boolean> {
  const r = await db.execute(sql`select to_regclass('public.pa_notices') is not null as ok`);
  return r.rows[0]?.ok === true;
}

const iso = (d: Date | null) => d?.toISOString() ?? null;
const maior = (vs: PaVersion[]) => vs.reduce<PaVersion | undefined>((a, v) => (!a || v.n > a.n ? v : a), undefined);
const agrupar = <T, K>(l: T[], k: (x: T) => K) => {
  const m = new Map<K, T[]>();
  for (const x of l) m.set(k(x), [...(m.get(k(x)) ?? []), x]);
  return m;
};

// ─── lado da equipe ───────────────────────────────────────────────────────

export async function getPainel() {
  const [clientes, pecas] = await Promise.all([
    db.select().from(paClients).where(eq(paClients.isActive, true)).orderBy(paClients.sort, paClients.name),
    db.select().from(paPieces),
  ]);
  const hoje = hojeSP();
  const ativos = new Set(clientes.map((c) => c.id));
  const lista = pecas.filter(
    (p) => ativos.has(p.clientId) && (p.status !== "publicado" || diasEntre(p.pubDate ?? hojeSP(p.updatedAt), hoje) <= 60)
  );
  const ids = lista.map((p) => p.id);
  const [versoes, recados, avisos] = ids.length
    ? await Promise.all([
        db.select().from(paVersions).where(inArray(paVersions.pieceId, ids)),
        db.select().from(paComments).where(inArray(paComments.pieceId, ids)).orderBy(asc(paComments.createdAt)),
        db.select({ pecas: paNotices.pieces, em: paNotices.createdAt }).from(paNotices).where(eq(paNotices.status, "enviado")).orderBy(desc(paNotices.createdAt)).limit(400),
      ])
    : [[], [], []];
  const vs = agrupar(versoes, (v) => v.pieceId);
  const rs = agrupar(recados, (r) => r.pieceId);
  const aviso = (id: string) => avisos.find((a) => (a.pecas as { id?: string }[]).some((p) => p.id === id))?.em ?? null;
  return {
    clientes: clientes.map((c) => ({ id: c.id, nome: c.name, cor: c.color })),
    entregas: lista.map((p) => {
      const v = maior(vs.get(p.id) ?? []);
      return {
        id: p.id,
        cliente_id: p.clientId,
        titulo: p.title,
        rede: p.network,
        formato: p.format,
        data_pub: p.pubDate,
        legenda: p.caption,
        cta: p.cta,
        briefing: p.briefing,
        status: p.status,
        versao: v ? { id: v.id, n: v.n, midias: lerMidias(v.media) } : null,
        aval: v?.teamDecision === "aprovado" ? { por: v.teamBy, em: iso(v.teamAt) } : null,
        cliente_viu: (vs.get(p.id) ?? []).some((x) => x.teamDecision === "aprovado"),
        decisao: v?.decision ? { tipo: v.decision, por: v.decidedBy, em: iso(v.decidedAt) } : null,
        comentarios: (rs.get(p.id) ?? []).map((c) => ({
          id: String(c.id),
          texto: c.body,
          gostei: c.liked,
          audio_url: c.audioUrl,
          transcricao: "",
          autor: c.author,
          do_cliente: c.fromClient,
          criado_em: c.createdAt.toISOString(),
        })),
        ultimo_aviso_em: iso(aviso(p.id)),
      };
    }),
  };
}
export type PainelArtes = Awaited<ReturnType<typeof getPainel>>;
export type Entrega = PainelArtes["entregas"][number];

/** O OK da equipe (ou o ajuste interno) na última versão da peça. */
export async function decidir(d: { entrega_id: string; versao_id: string; decisao: "aprovado" | "ajuste"; comentario: string } & Autor) {
  await db.transaction(async (tx) => {
    const [p] = await tx.select().from(paPieces).where(eq(paPieces.id, d.entrega_id)).for("update");
    const vs = p ? await tx.select().from(paVersions).where(eq(paVersions.pieceId, p.id)) : [];
    if (!p || !vs.some((v) => v.id === d.versao_id)) throw new ArtesError("Não achei esta arte.");
    if (p.status !== "revisao_interna") throw new ArtesError("Esta arte não está mais esperando o OK de vocês.");
    if (maior(vs)?.id !== d.versao_id) throw new ArtesError("Chegou uma versão mais nova desta arte. Atualize a tela antes de decidir.");
    if (d.decisao === "aprovado" && !p.pubDate) throw new ArtesError("Coloque a data de publicação antes de mandar para o cliente.");
    await tx
      .update(paVersions)
      .set({ teamDecision: d.decisao, teamComment: d.comentario || null, teamBy: d.autor_nome, teamAt: new Date() })
      .where(eq(paVersions.id, d.versao_id));
    const clienteViu = vs.some((v) => v.teamDecision === "aprovado");
    const status = d.decisao === "aprovado" ? "aprovacao" : clienteViu ? "ajuste" : "producao";
    await tx.update(paPieces).set({ status, updatedAt: new Date() }).where(eq(paPieces.id, p.id));
    if (d.comentario)
      await tx.insert(paComments).values({ pieceId: p.id, versionId: d.versao_id, author: d.autor_nome, fromClient: false, internal: true, body: d.comentario });
  });
}

/** Arte nova, ou versão nova de uma que existe. Entra sempre na aprovação interna. */
export async function enviarArte(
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
) {
  const media: Midia[] = d.arquivos.map((a) => ({ url: a.url, nome: a.nome, tipo: tipoDaMidia(a.tipo, a.nome) }));
  const campos = {
    title: d.titulo,
    network: d.rede,
    format: d.formato,
    pubDate: d.data_pub || null,
    caption: d.legenda,
    cta: d.cta,
    status: "revisao_interna",
    updatedAt: new Date(),
  };
  await db.transaction(async (tx) => {
    let id = d.entrega_id;
    let n = 1;
    if (id) {
      const [p] = await tx.select().from(paPieces).where(and(eq(paPieces.id, id), eq(paPieces.clientId, d.cliente_id))).for("update");
      if (!p) throw new ArtesError("Não achei esta arte.");
      if (!["novo", "producao", "ajuste", "revisao_interna"].includes(p.status)) throw new ArtesError("Esta arte já está com o cliente e não recebe versão nova agora.");
      n = (maior(await tx.select().from(paVersions).where(eq(paVersions.pieceId, id)))?.n ?? 0) + 1;
      await tx.update(paPieces).set(campos).where(eq(paPieces.id, id));
    } else {
      const [c] = await tx.select({ id: paClients.id }).from(paClients).where(and(eq(paClients.id, d.cliente_id), eq(paClients.isActive, true)));
      if (!c) throw new ArtesError("Cliente não encontrado.");
      id = randomUUID();
      await tx.insert(paPieces).values({ id, clientId: d.cliente_id, createdBy: d.autor_nome, ...campos });
    }
    await tx.insert(paVersions).values({ id: randomUUID(), pieceId: id, n, media, createdBy: d.autor_nome });
  });
}

export async function registrarPublicacao(d: { entrega_id: string; link: string } & Autor) {
  const r = await db
    .update(paPieces)
    .set({ status: "publicado", publishedLink: d.link || null, updatedAt: new Date() })
    .where(and(eq(paPieces.id, d.entrega_id), eq(paPieces.status, "aprovado")))
    .returning({ id: paPieces.id });
  if (r.length === 0) throw new ArtesError("Só arte aprovada pelo cliente pode ser marcada como publicada.");
}

// ─── lado do cliente ──────────────────────────────────────────────────────

export interface Recado {
  id: number;
  texto: string;
  gostei: string;
  audio: string | null;
  segundos: number | null;
  autor: string;
  doCliente: boolean;
  versao: number | null;
  em: string;
}
export interface Peca {
  id: string;
  titulo: string;
  rede: string;
  formato: string;
  data: string | null;
  legenda: string;
  cta: string;
  status: (typeof STATUS_DO_CLIENTE)[number];
  link: string | null;
  versao: { id: string; n: number; midias: Midia[] };
  decisao: { tipo: string; por: string; em: string } | null;
  recados: Recado[];
}

const assina = (quem: Cliente, nome: string | null, pessoa: number | null) => (pessoa === quem.pessoa.id ? "você" : primeiroNome(nome ?? "") || "alguém do time");

/** Peças do próprio cliente que já tiveram o OK da equipe, na última versão liberada. */
export async function pecasDoCliente(quem: Cliente): Promise<Peca[]> {
  const pecas = await db.select().from(paPieces).where(eq(paPieces.clientId, quem.cliente.id));
  if (pecas.length === 0) return [];
  const ids = pecas.map((p) => p.id);
  const [versoes, recados] = await Promise.all([
    db.select().from(paVersions).where(and(inArray(paVersions.pieceId, ids), eq(paVersions.teamDecision, "aprovado"))),
    db.select().from(paComments).where(and(inArray(paComments.pieceId, ids), eq(paComments.internal, false))).orderBy(asc(paComments.createdAt)),
  ]);
  const vs = agrupar(versoes, (v) => v.pieceId);
  const rs = agrupar(recados, (r) => r.pieceId);
  return pecas.flatMap((p) => {
    const v = maior(vs.get(p.id) ?? []);
    if (!v) return [];
    // versão nova ainda no OK da equipe: para o cliente, a arte segue em ajuste
    const status = p.status === "aprovacao" || p.status === "aprovado" || p.status === "publicado" ? p.status : "ajuste";
    return [
      {
        id: p.id,
        titulo: p.title,
        rede: p.network,
        formato: p.format,
        data: p.pubDate,
        legenda: p.caption,
        cta: p.cta,
        status,
        link: p.publishedLink,
        versao: { id: v.id, n: v.n, midias: lerMidias(v.media) },
        decisao: v.decision && v.decidedAt ? { tipo: v.decision, por: assina(quem, v.decidedBy, v.decidedPerson), em: v.decidedAt.toISOString() } : null,
        recados: (rs.get(p.id) ?? []).map((c) => ({
          id: c.id,
          texto: c.body,
          gostei: c.liked,
          audio: c.audioUrl,
          segundos: c.audioSeconds,
          autor: c.fromClient ? (c.personId === quem.pessoa.id ? "Você" : primeiroNome(c.author)) : "Equipe PE5",
          doCliente: c.fromClient,
          versao: (vs.get(p.id) ?? []).find((x) => x.id === c.versionId)?.n ?? null,
          em: c.createdAt.toISOString(),
        })),
      } satisfies Peca,
    ];
  });
}

export interface TextoDoCliente {
  texto: string;
  gostei?: string;
  audio?: { url: string; segundos: number } | null;
}

/** Decisão do cliente. Confere tudo de novo com a peça travada: vale a primeira resposta. */
export async function responder(quem: Cliente, d: { pecaId: string; versaoId: string; decisao: "aprovado" | "ajuste" } & Partial<TextoDoCliente>) {
  await db.transaction(async (tx) => {
    const [p] = await tx.select().from(paPieces).where(and(eq(paPieces.id, d.pecaId), eq(paPieces.clientId, quem.cliente.id))).for("update");
    const vs = p ? await tx.select().from(paVersions).where(and(eq(paVersions.pieceId, p.id), eq(paVersions.teamDecision, "aprovado"))) : [];
    const v = maior(vs);
    if (!p || !v) throw new ArtesError("Não achei esta arte.");
    if (v.id !== d.versaoId) throw new ArtesError(`Chegou uma versão nova de “${p.title}”. Veja antes de responder.`);
    if (p.status !== "aprovacao")
      throw new ArtesError(
        v.decision
          ? `${assina(quem, v.decidedBy, v.decidedPerson).replace(/^./, (c) => c.toUpperCase())} já ${v.decision === "ajuste" ? "pediu mudança em" : "aprovou"} “${p.title}”.`
          : `“${p.title}” não está mais esperando resposta.`
      );
    await tx.update(paVersions).set({ decision: d.decisao, decidedBy: quem.pessoa.name, decidedPerson: quem.pessoa.id, decidedAt: new Date() }).where(eq(paVersions.id, v.id));
    await tx.update(paPieces).set({ status: d.decisao, updatedAt: new Date() }).where(eq(paPieces.id, p.id));
    if (d.texto || d.audio || d.gostei) await tx.insert(paComments).values(recado(quem, p.id, v.id, d));
  });
}

const recado = (quem: Cliente, pieceId: string, versionId: string, d: Partial<TextoDoCliente>) => ({
  pieceId,
  versionId,
  personId: quem.pessoa.id,
  author: quem.pessoa.name,
  fromClient: true,
  body: d.texto ?? "",
  liked: d.gostei ?? "",
  audioUrl: d.audio?.url ?? null,
  audioSeconds: d.audio?.segundos ?? null,
});

export async function deixarRecado(quem: Cliente, pecaId: string, d: TextoDoCliente) {
  const p = (await pecasDoCliente(quem)).find((x) => x.id === pecaId);
  if (!p) throw new ArtesError("Não achei esta arte.");
  await db.insert(paComments).values(recado(quem, p.id, p.versao.id, d));
}

/** O endereço é de um arquivo que este cliente mandou por aqui? */
export function arquivoDoCliente(url: string, clienteId: string, pasta: "audios" | "arquivos") {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname.endsWith(".public.blob.vercel-storage.com") && u.pathname.startsWith(`/cliente/${clienteId}/${pasta}/`);
  } catch {
    return false;
  }
}

export const arquivosDe = (clienteId: string): Promise<PaFile[]> => db.select().from(paFiles).where(eq(paFiles.clientId, clienteId)).orderBy(desc(paFiles.createdAt), desc(paFiles.id));

export async function guardarArquivos(quem: Cliente, l: { url: string; nome: string; tipo: string; tamanho: number }[]) {
  await db.insert(paFiles).values(
    l.map((a) => ({ clientId: quem.cliente.id, kind: "material", name: a.nome, url: a.url, contentType: a.tipo, size: a.tamanho, author: quem.pessoa.name, fromClient: true }))
  );
}

/** O cliente só tira o que ele mesmo mandou. */
export async function tirarArquivo(quem: Cliente, id: number) {
  const r = await db
    .delete(paFiles)
    .where(and(eq(paFiles.id, id), eq(paFiles.clientId, quem.cliente.id), eq(paFiles.fromClient, true)))
    .returning({ id: paFiles.id });
  if (r.length === 0) throw new ArtesError("Este arquivo foi colocado pela equipe. Peça para tirar por um recado.");
}

// ─── marcas e arquivos, lado da equipe ────────────────────────────────────

export async function getMarcas(clienteId?: string) {
  const clientes = await db.select().from(paClients).where(eq(paClients.isActive, true)).orderBy(paClients.sort, paClients.name);
  const atual = clientes.find((c) => c.id === clienteId) ?? clientes[0];
  if (!atual) return null;
  const [arquivos, manuais] = await Promise.all([
    arquivosDe(atual.id),
    db.select().from(paKnowledge).where(or(eq(paKnowledge.clientId, atual.id), isNull(paKnowledge.clientId))).orderBy(paKnowledge.title),
  ]);
  return {
    clientes: clientes.map((c) => ({ id: c.id, nome: c.name })),
    atual: { id: atual.id, nome: atual.name, cor: atual.color, marca: lerMarca(atual.brand) },
    arquivos: arquivos.map((a) => ({ id: a.id, nome: a.name, url: a.url, tipo: a.contentType, tamanho: a.size, especie: a.kind, fundo: a.variant, autor: a.author, doCliente: a.fromClient, em: a.createdAt.toISOString() })),
    manuais: manuais.map((k) => ({ id: k.id, titulo: k.title, texto: k.body, deTodas: k.clientId === null })),
  };
}
export type MarcasDaEquipe = NonNullable<Awaited<ReturnType<typeof getMarcas>>>;

export async function salvarMarca(clienteId: string, d: { nome: string; cor: string; marca: Marca }) {
  const r = await db.update(paClients).set({ name: d.nome, color: d.cor, brand: d.marca, updatedAt: new Date() }).where(eq(paClients.id, clienteId)).returning({ id: paClients.id });
  if (r.length === 0) throw new ArtesError("Cliente não encontrado.");
}

export async function guardarArquivosDaEquipe(clienteId: string, autor: string, l: { url: string; nome: string; tipo: string; tamanho: number; especie: string; fundo: string | null }[]) {
  const [c] = await db.select({ id: paClients.id }).from(paClients).where(eq(paClients.id, clienteId));
  if (!c) throw new ArtesError("Cliente não encontrado.");
  await db.insert(paFiles).values(l.map((a) => ({ clientId: clienteId, kind: a.especie, name: a.nome, url: a.url, contentType: a.tipo, size: a.tamanho, variant: a.fundo, author: autor })));
}

export async function tirarArquivoDaEquipe(id: number) {
  await db.delete(paFiles).where(eq(paFiles.id, id));
}

/** Manuais são só da equipe. Mesmo título na mesma marca troca o texto, não duplica. */
export async function guardarManuais(clienteId: string | null, l: { titulo: string; texto: string }[]) {
  await db.transaction(async (tx) => {
    for (const m of l) {
      const onde = and(clienteId ? eq(paKnowledge.clientId, clienteId) : isNull(paKnowledge.clientId), eq(paKnowledge.title, m.titulo));
      const r = await tx.update(paKnowledge).set({ body: m.texto, updatedAt: new Date() }).where(onde).returning({ id: paKnowledge.id });
      if (r.length === 0) await tx.insert(paKnowledge).values({ clientId: clienteId, title: m.titulo, body: m.texto });
    }
  });
}

export async function tirarManual(id: number) {
  await db.delete(paKnowledge).where(eq(paKnowledge.id, id));
}

export const clientesDasPecas = async (ids: string[]) =>
  ids.length ? (await db.selectDistinct({ c: paPieces.clientId }).from(paPieces).where(inArray(paPieces.id, ids))).map((x) => x.c) : [];
