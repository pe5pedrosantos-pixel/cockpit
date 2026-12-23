/**
 * Biblioteca: artes prontas que ainda não têm data e o histórico do que saiu.
 * SOMENTE servidor e só para a equipe: o cliente nunca vê nada daqui.
 */
import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, isNotNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { deliverableItems, paClients, paComments, paLibrary, paPieces, paPublished, paVersions, smLines, smMetrics, smPosts } from "@/lib/db/schema";
import { chaveDoLink, diasEntre, hojeSP, lerMidias, redeDoLink, type Midia } from "./regras";
import { ArtesError, type Autor } from "./servico";

/** A empresa do Pedro: o histórico dela já vive na aba Social. */
const DO_SOCIAL = "pedrosantos";

export async function bibliotecaPronta(): Promise<boolean> {
  const r = await db.execute(sql`select to_regclass('public.pa_published') is not null as ok`);
  return r.rows[0]?.ok === true;
}

export interface Publicacao {
  /** id do registro próprio; null quando veio de outra parte do cockpit */
  id: number | null;
  data: string;
  titulo: string;
  linha: string;
  formato: string;
  instagram: string | null;
  linkedin: string | null;
  curtidas: number | null;
  comentarios: number | null;
}

const soma = (a: number | null, b: number | null) => (a === null && b === null ? null : (a ?? 0) + (b ?? 0));
const comeco = (t: string) => t.normalize("NFD").replace(/[^a-zA-Z0-9]/g, "").toLowerCase().slice(0, 14);

/** Posts da aba Social, mais os que saíram fora do planejamento dela. */
async function doSocial(): Promise<Publicacao[]> {
  const [posts, metricas, linhas] = await Promise.all([
    db.select().from(smPosts).where(eq(smPosts.status, "publicado")),
    db.select().from(smMetrics).where(isNotNull(smMetrics.publishedAt)).orderBy(asc(smMetrics.publishedAt)),
    db.select().from(smLines),
  ]);
  const nome = new Map(linhas.map((l) => [l.slug, l.name]));
  const lista: Publicacao[] = posts.map((p) => {
    const m = metricas.filter((x) => x.postId === p.id);
    const da = (rede: string) => m.find((x) => x.network === rede)?.url ?? null;
    return {
      id: null, data: p.date, titulo: p.title, linha: nome.get(p.lineSlug ?? "") ?? "", formato: p.format ?? "",
      instagram: p.urlInstagram || da("instagram"), linkedin: p.urlLinkedin || da("linkedin"),
      curtidas: m.reduce<number | null>((s, x) => soma(s, x.likes), null),
      comentarios: m.reduce<number | null>((s, x) => soma(s, x.comments), null),
    };
  });
  const ids = new Set(posts.map((p) => p.id));
  const usados = new Set(lista.flatMap((p) => [p.instagram, p.linkedin]).filter((u) => u !== null).map(chaveDoLink));
  const soltos: Publicacao[] = [];
  for (const m of metricas) {
    if ((m.postId !== null && ids.has(m.postId)) || usados.has(chaveDoLink(m.url)) || (m.network !== "instagram" && m.network !== "linkedin")) continue;
    const data = hojeSP(m.publishedAt!);
    const rede = m.network;
    // a mesma ideia nas duas redes conta como um conteúdo
    const par = soltos.find((s) => s[rede] === null && Math.abs(diasEntre(s.data, data)) <= 2 && m.text && comeco(s.titulo) === comeco(m.text));
    if (par) {
      par[rede] = m.url;
      par.curtidas = soma(par.curtidas, m.likes);
      par.comentarios = soma(par.comentarios, m.comments);
    } else {
      soltos.push({ id: null, data, titulo: (m.text ?? "").split("\n")[0].slice(0, 140) || "Post sem texto", linha: "", formato: m.kind ?? "", instagram: null, linkedin: null, curtidas: m.likes, comentarios: m.comments, [rede]: m.url });
    }
  }
  return [...lista, ...soltos];
}

/** Junta tudo o que o cockpit sabe que saiu. O registro próprio vale mais que os outros. */
async function historico(cliente: { id: string; companyId: number | null }): Promise<Publicacao[]> {
  const [proprias, pecas, itens, social] = await Promise.all([
    db.select().from(paPublished).where(eq(paPublished.clientId, cliente.id)),
    db.select().from(paPieces).where(and(eq(paPieces.clientId, cliente.id), eq(paPieces.status, "publicado"))),
    // do Pedro, a aba Social já tem tudo, e com outro número de post no LinkedIn
    cliente.companyId && cliente.id !== DO_SOCIAL ? db.select().from(deliverableItems).where(and(eq(deliverableItems.companyId, cliente.companyId), isNotNull(deliverableItems.url), isNotNull(deliverableItems.publishedAt))) : [],
    cliente.id === DO_SOCIAL ? doSocial() : [],
  ]);
  const lista: Publicacao[] = proprias.map((p) => ({
    id: p.id, data: p.date, titulo: p.title, linha: p.line, formato: p.format, instagram: p.urlInstagram, linkedin: p.urlLinkedin, curtidas: p.likes, comentarios: p.comments,
  }));
  const chaves = new Set(lista.flatMap((p) => [p.instagram, p.linkedin]).filter((u) => u !== null).map(chaveDoLink));
  const entra = (p: Publicacao) => {
    const ks = [p.instagram, p.linkedin].filter((u) => u !== null).map(chaveDoLink);
    if (ks.some((k) => chaves.has(k))) return;
    ks.forEach((k) => chaves.add(k));
    lista.push(p);
  };
  const base = { id: null, curtidas: null, comentarios: null, instagram: null, linkedin: null };
  social.forEach(entra);
  for (const p of pecas) {
    // sem link não há chave: título e data dizem se ela já foi registrada
    if (!p.publishedLink && proprias.some((x) => x.title === p.title && x.date === p.pubDate)) continue;
    const rede = p.publishedLink ? redeDoLink(p.publishedLink) : null;
    entra({ ...base, data: p.pubDate ?? hojeSP(p.updatedAt), titulo: p.title, linha: p.pillar, formato: p.format, ...(rede ? { [rede]: p.publishedLink } : {}) });
  }
  for (const i of itens) {
    const rede = redeDoLink(i.url!);
    if (rede && !chaves.has(chaveDoLink(i.url!))) entra({ ...base, data: i.publishedAt!, titulo: i.title ?? "Post", linha: "", formato: i.format ?? "", [rede]: i.url });
  }
  return lista.sort((a, b) => b.data.localeCompare(a.data));
}

export async function getBiblioteca(clienteId?: string) {
  const clientes = await db.select().from(paClients).where(eq(paClients.isActive, true)).orderBy(paClients.sort, paClients.name);
  const atual = clientes.find((c) => c.id === clienteId) ?? clientes[0];
  if (!atual) return null;
  const [banco, publicadas, vagas] = await Promise.all([
    db.select().from(paLibrary).where(eq(paLibrary.clientId, atual.id)).orderBy(desc(paLibrary.createdAt), desc(paLibrary.id)),
    historico(atual),
    db.select({ id: paPieces.id, titulo: paPieces.title, data: paPieces.pubDate, formato: paPieces.format }).from(paPieces).where(and(eq(paPieces.clientId, atual.id), eq(paPieces.status, "novo"))).orderBy(asc(paPieces.pubDate)),
  ]);
  const linhas = [...new Set([...atual.lines, ...banco.map((b) => b.line), ...publicadas.map((p) => p.linha)])].filter(Boolean);
  return {
    clientes: clientes.map((c) => ({ id: c.id, nome: c.name })),
    atual: { id: atual.id, nome: atual.name },
    linhas,
    banco: banco.map((b) => ({ id: b.id, titulo: b.title, linha: b.line, rede: b.network, formato: b.format, legenda: b.caption, cta: b.cta, nota: b.note, midias: lerMidias(b.media), por: b.createdBy, em: b.createdAt.toISOString() })),
    publicadas,
    vagas,
  };
}
export type BibliotecaDados = NonNullable<Awaited<ReturnType<typeof getBiblioteca>>>;
export type ArteGuardada = BibliotecaDados["banco"][number];

export interface CamposDaArte {
  titulo: string;
  linha: string;
  rede: string;
  formato: string;
  legenda: string;
  cta: string;
  nota: string;
}
const colunas = (d: CamposDaArte) => ({ title: d.titulo, line: d.linha, network: d.rede, format: d.formato, caption: d.legenda, cta: d.cta, note: d.nota });

export async function guardarArtes(clienteId: string, autor: Autor, l: (CamposDaArte & { midias: Midia[] })[]) {
  const [c] = await db.select({ id: paClients.id }).from(paClients).where(and(eq(paClients.id, clienteId), eq(paClients.isActive, true)));
  if (!c) throw new ArtesError("Cliente não encontrado.");
  await db.insert(paLibrary).values(l.map((a) => ({ clientId: clienteId, media: a.midias, createdBy: autor.autor_nome, ...colunas(a) })));
}

export async function editarArte(id: number, d: CamposDaArte) {
  const r = await db.update(paLibrary).set(colunas(d)).where(eq(paLibrary.id, id)).returning({ id: paLibrary.id });
  if (r.length === 0) throw new ArtesError("Esta arte não está mais na Biblioteca.");
}

export async function tirarArte(id: number) {
  await db.delete(paLibrary).where(eq(paLibrary.id, id));
}

/** Sai do banco e entra no OK da equipe, numa vaga aberta do mês ou numa data nova. */
export async function levarParaOMes(id: number, destino: { vagaId: string } | { data: string }, autor: Autor) {
  return db.transaction(async (tx) => {
    const [a] = await tx.delete(paLibrary).where(eq(paLibrary.id, id)).returning();
    if (!a) throw new ArtesError("Esta arte não está mais na Biblioteca.");
    const campos = { title: a.title, network: a.network, format: a.format, pillar: a.line, caption: a.caption, cta: a.cta, status: "revisao_interna", updatedAt: new Date() };
    let peca: string;
    let n = 1;
    let data: string | null;
    if ("vagaId" in destino) {
      const [v] = await tx.select().from(paPieces).where(and(eq(paPieces.id, destino.vagaId), eq(paPieces.clientId, a.clientId))).for("update");
      if (v?.status !== "novo") throw new ArtesError("Esta data já recebeu uma arte. Atualize a tela e escolha outra.");
      peca = v.id;
      data = v.pubDate;
      n = (await tx.select({ n: paVersions.n }).from(paVersions).where(eq(paVersions.pieceId, peca))).reduce((m, x) => Math.max(m, x.n), 0) + 1;
      await tx.update(paPieces).set(campos).where(eq(paPieces.id, peca));
    } else {
      peca = randomUUID();
      data = destino.data;
      await tx.insert(paPieces).values({ id: peca, clientId: a.clientId, pubDate: destino.data, createdBy: autor.autor_nome, ...campos });
    }
    const versao = randomUUID();
    await tx.insert(paVersions).values({ id: versao, pieceId: peca, n, media: a.media, createdBy: autor.autor_nome });
    // o lembrete da equipe segue junto, como recado interno
    if (a.note) await tx.insert(paComments).values({ pieceId: peca, versionId: versao, author: autor.autor_nome, fromClient: false, internal: true, body: `Antes de usar: ${a.note}` });
    return data;
  });
}

/** O caminho de volta: a arte vai para o banco e a data dela fica aberta. */
export async function devolver(pecaId: string, versaoId: string, autor: Autor) {
  await db.transaction(async (tx) => {
    const [p] = await tx.select().from(paPieces).where(eq(paPieces.id, pecaId)).for("update");
    const vs = p ? await tx.select().from(paVersions).where(eq(paVersions.pieceId, p.id)).orderBy(desc(paVersions.n)) : [];
    if (!p || vs[0]?.id !== versaoId || p.status !== "revisao_interna") throw new ArtesError("Esta arte mudou. Atualize a tela e tente de novo.");
    if (vs.some((v) => v.teamDecision === "aprovado")) throw new ArtesError("O cliente já viu esta arte. Ela segue o caminho normal da aprovação.");
    await tx.insert(paLibrary).values({ clientId: p.clientId, title: p.title, line: p.pillar, network: p.network, format: p.format, caption: p.caption, cta: p.cta, media: vs[0].media, createdBy: autor.autor_nome });
    await tx.delete(paVersions).where(eq(paVersions.pieceId, p.id));
    await tx.update(paPieces).set({ title: "Tema a definir", pillar: "", caption: "", cta: "", briefing: "", status: "novo", updatedAt: new Date() }).where(eq(paPieces.id, p.id));
  });
}

export interface RegistroDePublicacao {
  id: number | null;
  data: string;
  titulo: string;
  linha: string;
  formato: string;
  instagram: string | null;
  linkedin: string | null;
  curtidas: number | null;
  comentarios: number | null;
}

/** Registro novo, ou correção de um que veio de outra parte (vira registro próprio). */
export async function salvarPublicacao(clienteId: string, d: RegistroDePublicacao, autor: Autor) {
  const v = { date: d.data, title: d.titulo, line: d.linha, format: d.formato, urlInstagram: d.instagram, urlLinkedin: d.linkedin };
  const chaves = [d.instagram, d.linkedin].filter((u) => u !== null).map(chaveDoLink);
  await db.transaction(async (tx) => {
    const outras = await tx.select().from(paPublished).where(eq(paPublished.clientId, clienteId));
    const repetida = outras.find((o) => o.id !== d.id && [o.urlInstagram, o.urlLinkedin].some((u) => u && chaves.includes(chaveDoLink(u))));
    if (repetida) throw new ArtesError(`Este link já está no histórico, em “${repetida.title}”.`);
    if (d.id === null) await tx.insert(paPublished).values({ clientId: clienteId, likes: d.curtidas, comments: d.comentarios, createdBy: autor.autor_nome, ...v });
    else {
      const r = await tx.update(paPublished).set(v).where(and(eq(paPublished.id, d.id), eq(paPublished.clientId, clienteId))).returning({ id: paPublished.id });
      if (r.length === 0) throw new ArtesError("Não achei esta publicação.");
    }
  });
}
