"use server";

import { randomBytes } from "node:crypto";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { bookSales, emBrands, emCampaigns, emContacts, emSegments, leads, type EmContact } from "@/lib/db/schema";
import { getSession } from "@/lib/auth";
import { abrir, guardar } from "@/lib/email/cofre";
import { arrumaLinha, EMAIL_OK, type LinhaContato } from "@/lib/email/importar";
import * as resend from "@/lib/email/resend";
import {
  acharMarca, cancelarAgendada, condicao, contar, EmailError, enfileirar, faltaNaMarca, lerRegras, mensagem, processar, URL_PUBLICA, valoresDosCampos,
} from "@/lib/email/servico";
import { bloco, blocos, ENTRADAS, MODELOS, regras, RELACOES, SENIORIDADES, UFS } from "@/lib/email/tipos";

export type Result<T = undefined> = { ok: boolean; message: string; data?: T };

const numero = z.number().int().positive();

/** Toda ação passa por aqui: exige login, traduz erros e atualiza a tela. */
async function agir<T>(soAdmin: boolean, fn: (autor: string) => Promise<[string, T?]>, atualiza = true): Promise<Result<T>> {
  try {
    const s = await getSession();
    if (!s) return { ok: false, message: "Entre de novo no cockpit." };
    if (soAdmin && s.role !== "admin") return { ok: false, message: "Só o admin mexe nessa parte." };
    const [message, data] = await fn(s.name?.trim() || s.email);
    if (atualiza) revalidatePath("/email", "layout");
    return { ok: true, message, data };
  } catch (e) {
    if (e instanceof EmailError || e instanceof resend.EnvioError) return { ok: false, message: e.message };
    if (e instanceof z.ZodError) return { ok: false, message: e.issues[0]?.message ?? "Confira os campos." };
    console.error("[email]", e instanceof Error ? e.message : e);
    return { ok: false, message: "Não foi possível concluir. Tente de novo." };
  }
}

// ─── marcas ───────────────────────────────────────────────────────────────

const opcional = (max: number) => z.string().trim().max(max).transform((v) => v || null);
const cor = z.string().regex(/^#[0-9a-f]{6}$/i, "Escolha uma cor.");
const apelido = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

export async function criarMarca(input: { name: string; color: string; provider: string | null; companyId: number | null }): Promise<Result<{ slug: string }>> {
  return agir(true, async () => {
    const d = z.object({
      name: z.string().trim().min(2, "Dê um nome para a marca.").max(80),
      color: cor,
      provider: z.enum(["resend", "sendgrid", "rd"]).nullable(),
      companyId: numero.nullable(),
    }).parse(input);
    const slug = apelido(d.name);
    if (!slug) throw new EmailError("Dê um nome com letras.");
    const [m] = await db.insert(emBrands).values({ ...d, slug, publicId: randomBytes(16).toString("hex"), fromName: d.name }).onConflictDoNothing().returning({ slug: emBrands.slug });
    if (!m) throw new EmailError("Já existe uma marca com esse nome.");
    return ["Marca criada.", { slug: m.slug }];
  });
}

const marcaInput = z.object({
  id: numero,
  name: z.string().trim().min(2, "Dê um nome para a marca.").max(80),
  color: cor,
  logoUrl: opcional(1000).refine((u) => !u || /^https:\/\//.test(u), "O logo precisa ser um link https."),
  provider: z.enum(["resend", "sendgrid", "rd"]).nullable(),
  fromName: opcional(80),
  fromLocal: opcional(60).refine((v) => !v || /^[a-z0-9._-]+$/i.test(v), "No remetente, use só letras, números, ponto e hífen."),
  replyTo: opcional(160).refine((v) => !v || EMAIL_OK.test(v), "Confira o e-mail de resposta."),
  footerAddress: opcional(300),
  footerReason: opcional(300),
  dailyLimit: z.number().int().min(1, "O limite diário começa em 1.").max(100_000),
});
export async function salvarMarca(input: z.input<typeof marcaInput>): Promise<Result> {
  return agir(true, async () => {
    const { id, ...d } = marcaInput.parse(input);
    await db.update(emBrands).set({ ...d, updatedAt: new Date() }).where(eq(emBrands.id, id));
    return ["Marca salva."];
  });
}

export async function retomarMarca(id: number): Promise<Result> {
  return agir(true, async () => {
    await db.update(emBrands).set({ paused: false, pauseReason: null, updatedAt: new Date() }).where(eq(emBrands.id, numero.parse(id)));
    return ["Envios liberados. Fique de olho nas devoluções e reclamações."];
  });
}

/** A chave é conferida no Resend antes de ser guardada, e nunca volta para a tela. */
export async function guardarChave(id: number, chave: string): Promise<Result> {
  return agir(true, async () => {
    const m = await acharMarca(numero.parse(id));
    if (m.provider !== "resend") throw new EmailError("Esta marca não usa o Resend.");
    const k = z.string().trim().regex(/^re_[\w-]{10,200}$/, "A chave do Resend começa com re_. Copie de novo.").parse(chave);
    const dominios = await resend.listarDominios(k);
    // conta diferente: o domínio e o webhook antigos não valem mais
    const mesmo = m.domainId && dominios.some((d) => d.id === m.domainId);
    const webhookSegue = mesmo && m.webhookSecretEnc;
    await db
      .update(emBrands)
      .set({
        apiKeyEnc: guardar(k),
        apiKeyHint: k.slice(-4),
        ...(!mesmo && { domainId: null, domain: null, domainStatus: null, domainRecords: null }),
        ...(!webhookSegue && { webhookId: null, webhookSecretEnc: null }),
        updatedAt: new Date(),
      })
      .where(eq(emBrands.id, m.id));
    if (!webhookSegue) await ligarRetorno(m.id, m.publicId, k);
    return ["Chave conferida e guardada. O retorno de resultados também foi ligado."];
  });
}

async function ligarRetorno(id: number, publicId: string, k: string) {
  const w = await resend.criarWebhook(k, `${URL_PUBLICA()}/api/email/webhook/${publicId}`);
  await db.update(emBrands).set({ webhookId: w.id, webhookSecretEnc: guardar(w.signing_secret), updatedAt: new Date() }).where(eq(emBrands.id, id));
}

function chaveDa(m: { apiKeyEnc: string | null }) {
  const k = abrir(m.apiKeyEnc);
  if (!k) throw new EmailError("Cole a chave do Resend primeiro.");
  return k;
}

export async function religarRetorno(id: number): Promise<Result> {
  return agir(true, async () => {
    const m = await acharMarca(numero.parse(id));
    const k = chaveDa(m);
    if (m.webhookId) await resend.apagarWebhook(k, m.webhookId).catch(() => null);
    await ligarRetorno(m.id, m.publicId, k);
    return ["Retorno de resultados ligado."];
  });
}

export async function escolherDominio(id: number, dominio: string): Promise<Result> {
  return agir(true, async () => {
    const m = await acharMarca(numero.parse(id));
    const nome = z.string().trim().toLowerCase().regex(/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/, "Escreva só o domínio, como news.suaempresa.com.").parse(dominio);
    const k = chaveDa(m);
    const existe = (await resend.listarDominios(k)).find((d) => d.name === nome);
    const d = existe ? await resend.verDominio(k, existe.id) : await resend.criarDominio(k, nome);
    await db
      .update(emBrands)
      .set({ domain: d.name, domainId: d.id, domainStatus: d.status, domainRecords: d.records ?? [], updatedAt: new Date() })
      .where(eq(emBrands.id, m.id));
    return ["Domínio criado no Resend. Agora copie os registros abaixo para o lugar onde o domínio é administrado."];
  });
}

export async function conferirDominio(id: number): Promise<Result> {
  return agir(true, async () => {
    const m = await acharMarca(numero.parse(id));
    if (!m.domainId) throw new EmailError("Escolha o domínio primeiro.");
    const k = chaveDa(m);
    let d = await resend.verDominio(k, m.domainId);
    if (d.status !== "verified") {
      await resend.conferirDominio(k, m.domainId);
      await new Promise((r) => setTimeout(r, 2500));
      d = await resend.verDominio(k, m.domainId);
    }
    await db.update(emBrands).set({ domainStatus: d.status, domainRecords: d.records ?? [], updatedAt: new Date() }).where(eq(emBrands.id, m.id));
    return [resend.dominioEnvia(d.status, d.records ?? null) ? "Domínio verificado. Já dá para enviar." : "Ainda não. O registro pode levar de minutos a algumas horas para aparecer."];
  });
}

// ─── contatos ─────────────────────────────────────────────────────────────

const chaves = <T extends readonly { key: string }[]>(l: T) => l.map((x) => x.key) as [string, ...string[]];
const contatoCampos = z.object({
  name: opcional(160),
  phone: opcional(40),
  organization: opcional(160),
  jobTitle: opcional(160),
  area: opcional(80),
  seniority: z.enum(chaves(SENIORIDADES)).nullable(),
  uf: z.enum(Object.keys(UFS) as [string, ...string[]]).nullable(),
  city: opcional(120),
  relation: z.enum(chaves(RELACOES)).nullable(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20),
  notes: opcional(2000),
});
const entrada = z.enum(chaves(ENTRADAS), { error: "Diga como essas pessoas entraram na base." });

export async function salvarContato(input: {
  id?: number; brandId: number; email: string; consent: string; campos: z.input<typeof contatoCampos>;
}): Promise<Result> {
  return agir(false, async (autor) => {
    const d = z.object({
      id: numero.optional(), brandId: numero, email: z.string().trim().toLowerCase().regex(EMAIL_OK, "Confira o e-mail."), consent: entrada, campos: contatoCampos,
    }).parse(input);
    const valores = { ...d.campos, email: d.email, consent: d.consent, updatedAt: new Date() };
    const [outro] = await db.select({ id: emContacts.id }).from(emContacts).where(and(eq(emContacts.brandId, d.brandId), eq(emContacts.email, d.email)));
    if (outro && outro.id !== d.id) throw new EmailError("Este e-mail já está na base desta marca.");
    if (d.id) await db.update(emContacts).set(valores).where(and(eq(emContacts.id, d.id), eq(emContacts.brandId, d.brandId)));
    else await db.insert(emContacts).values({ ...valores, brandId: d.brandId, source: "manual", createdBy: autor });
    return [d.id ? "Contato salvo." : "Contato adicionado."];
  });
}

const linhaImportada = z.object({
  email: z.string().max(200), name: z.string().max(300).optional(), phone: z.string().max(80).optional(), organization: z.string().max(300).optional(),
  jobTitle: z.string().max(300).optional(), area: z.string().max(120).optional(), seniority: z.string().max(40).optional(), uf: z.string().max(40).optional(),
  city: z.string().max(200).optional(), relation: z.string().max(40).optional(), tags: z.array(z.string().max(80)).max(20).optional(),
});

/** Entra quem é novo; quem já existe só ganha o que estava vazio. Quem saiu continua fora. */
async function gravar(brandId: number, linhas: LinhaContato[], padrao: { consent: string; relation: string | null; source: string; tags: string[]; autor: string }) {
  let novos = 0;
  const corta = (s: string | undefined, n: number) => s?.slice(0, n) || null;
  for (let i = 0; i < linhas.length; i += 500) {
    const valores = linhas.slice(i, i + 500).map((l) => ({
      brandId, email: l.email, name: corta(l.name, 160), phone: corta(l.phone, 40), organization: corta(l.organization, 160), jobTitle: corta(l.jobTitle, 160),
      area: corta(l.area, 80), seniority: l.seniority ?? null, uf: l.uf ?? null, city: corta(l.city, 120), relation: l.relation ?? padrao.relation,
      tags: [...new Set([...(l.tags ?? []), ...padrao.tags])].slice(0, 20), consent: padrao.consent, source: padrao.source, createdBy: padrao.autor,
    }));
    const nada = <K extends keyof typeof emContacts._.columns>(c: K, coluna: string) => sql`coalesce(${emContacts[c]}, excluded.${sql.raw(coluna)})`;
    const r = await db
      .insert(emContacts)
      .values(valores)
      .onConflictDoUpdate({
        target: [emContacts.brandId, emContacts.email],
        set: {
          name: nada("name", "name"), phone: nada("phone", "phone"), organization: nada("organization", "organization"), jobTitle: nada("jobTitle", "job_title"),
          area: nada("area", "area"), seniority: nada("seniority", "seniority"), uf: nada("uf", "uf"), city: nada("city", "city"), relation: nada("relation", "relation"),
          tags: sql`(select coalesce(array_agg(distinct t), '{}') from unnest(${emContacts.tags} || excluded.tags) t)`,
          updatedAt: new Date(),
        },
      })
      .returning({ novo: sql<boolean>`(xmax = 0)` });
    novos += r.filter((x) => x.novo).length;
  }
  return { novos, atualizados: linhas.length - novos };
}

export async function importarContatos(input: {
  brandId: number; linhas: LinhaContato[]; consent: string; relation: string | null; tag: string;
}): Promise<Result<{ novos: number; atualizados: number }>> {
  return agir(false, async (autor) => {
    const d = z.object({
      brandId: numero, linhas: z.array(linhaImportada).min(1, "Nenhum contato para importar.").max(1000), consent: entrada,
      relation: z.enum(chaves(RELACOES)).nullable(), tag: z.string().trim().max(40),
    }).parse(input);
    await acharMarca(d.brandId);
    // o servidor arruma de novo: não confia no que veio da tela
    const boas = d.linhas.map((l) => arrumaLinha({ ...l, tags: l.tags?.join(";") })).filter((l): l is LinhaContato => l !== null);
    const unicas = [...new Map(boas.map((l) => [l.email, l])).values()];
    const r = await gravar(d.brandId, unicas, { consent: d.consent, relation: d.relation, source: "importado", tags: d.tag ? [d.tag] : [], autor });
    return ["", r];
  });
}

/** Compradores do livro e leads do funil Pedro Santos, que já moram no cockpit. */
export async function trazerDoCockpit(brandId: number): Promise<Result> {
  return agir(false, async (autor) => {
    const m = await acharMarca(numero.parse(brandId));
    if (m.slug !== "pedro-santos") throw new EmailError("Isso só vale para a marca Pedro Santos.");
    const [vendas, funil] = await Promise.all([
      db.select().from(bookSales).orderBy(bookSales.id),
      db.select().from(leads).orderBy(leads.id),
    ]);
    const junta = (ls: (LinhaContato | null)[]) => [...new Map(ls.filter((l): l is LinhaContato => l !== null).map((l) => [l.email, l])).values()];
    // quantidade zero é venda reembolsada
    const compradores = junta(vendas.filter((v) => v.qty > 0).map((v) => arrumaLinha({ email: v.email ?? "", name: v.buyerName, phone: v.phone ?? "", city: v.cityUf ?? "" })));
    const interessados = junta(
      funil
        .filter((l) => !/teste automatizado/i.test(l.name))
        .map((l) => arrumaLinha({ email: l.email ?? "", name: l.name, phone: l.phone ?? "", organization: l.organization ?? "", jobTitle: l.role ?? "", relation: l.stage === "fechado" ? "cliente" : "lead" }))
    );
    const a = await gravar(m.id, compradores, { consent: "cliente", relation: "comprador", source: "livro", tags: ["livro"], autor });
    const b = await gravar(m.id, interessados, { consent: "cadastro", relation: "lead", source: "funil", tags: ["funil"], autor });
    return [`${a.novos + b.novos} contatos novos: ${a.novos} do livro e ${b.novos} do funil. ${a.atualizados + b.atualizados} já estavam na base.`];
  });
}

const filtroInput = z.object({ brandId: numero, regras, q: z.string().trim().max(120), status: z.enum(["ativo", "fora", "todos"]), pagina: z.number().int().min(1).max(10_000) });
const POR_PAGINA = 50;

export async function buscarContatos(input: z.input<typeof filtroInput>): Promise<Result<{ linhas: EmContact[]; total: number; ativos: number; paginas: number }>> {
  return agir(false, async () => {
    const d = filtroInput.parse(input);
    const partes = [condicao(d.brandId, d.regras)];
    if (d.status === "ativo") partes.push(sql`${emContacts.status} = 'ativo'`);
    if (d.status === "fora") partes.push(sql`${emContacts.status} <> 'ativo'`);
    if (d.q) {
      const q = `%${d.q.replace(/[\\%_]/g, "\\$&")}%`;
      partes.push(sql`(${emContacts.email} ilike ${q} or ${emContacts.name} ilike ${q} or ${emContacts.organization} ilike ${q})`);
    }
    const onde = sql.join(partes, sql` and `);
    const [linhas, n] = await Promise.all([
      db.select().from(emContacts).where(onde).orderBy(sql`lower(coalesce(${emContacts.name}, ${emContacts.email}))`, emContacts.id).limit(POR_PAGINA).offset((d.pagina - 1) * POR_PAGINA),
      db.execute(sql`select count(*)::int as n, count(*) filter (where ${emContacts.status} = 'ativo')::int as a from ${emContacts} where ${onde}`),
    ]);
    const total = Number(n.rows[0]?.n ?? 0);
    return ["", { linhas, total, ativos: Number(n.rows[0]?.a ?? 0), paginas: Math.max(1, Math.ceil(total / POR_PAGINA)) }];
  }, false);
}

export async function buscarValores(brandId: number): Promise<Result<Awaited<ReturnType<typeof valoresDosCampos>>>> {
  return agir(false, async () => ["", await valoresDosCampos(numero.parse(brandId))], false);
}

const loteInput = z.object({
  brandId: numero,
  ids: z.array(numero).min(1, "Selecione pelo menos um contato.").max(500),
  mudar: z.object({
    uf: z.enum(Object.keys(UFS) as [string, ...string[]]).optional(),
    area: z.string().trim().min(1).max(80).optional(),
    seniority: z.enum(chaves(SENIORIDADES)).optional(),
    relation: z.enum(chaves(RELACOES)).optional(),
    tag: z.string().trim().min(1).max(40).optional(),
  }),
});
export async function mudarVarios(input: z.input<typeof loteInput>): Promise<Result> {
  return agir(false, async () => {
    const { brandId, ids, mudar: { tag, ...campos } } = loteInput.parse(input);
    if (!tag && Object.keys(campos).length === 0) throw new EmailError("Escolha o que mudar.");
    const r = await db
      .update(emContacts)
      .set({ ...campos, ...(tag && { tags: sql`(select array_agg(distinct t) from unnest(${emContacts.tags} || ${tag}::text) t)` }), updatedAt: new Date() })
      .where(and(eq(emContacts.brandId, brandId), inArray(emContacts.id, ids)))
      .returning({ id: emContacts.id });
    return [`${r.length} ${r.length === 1 ? "contato atualizado" : "contatos atualizados"}.`];
  });
}

/** Quem saiu, reclamou ou não existe fica guardado: é o que impede de voltar numa importação. */
export async function apagarContatos(brandId: number, ids: number[]): Promise<Result> {
  return agir(true, async () => {
    const lista = z.array(numero).min(1).max(500).parse(ids);
    const r = await db
      .delete(emContacts)
      .where(and(eq(emContacts.brandId, numero.parse(brandId)), inArray(emContacts.id, lista), eq(emContacts.status, "ativo")))
      .returning({ id: emContacts.id });
    const ficaram = lista.length - r.length;
    return [`${r.length} ${r.length === 1 ? "contato apagado" : "contatos apagados"}.${ficaram ? ` ${ficaram} ${ficaram === 1 ? "ficou" : "ficaram"} na base porque já saiu da lista, e isso precisa continuar registrado.` : ""}`];
  });
}

/** Tirar na mão (pediu por WhatsApp) ou devolver quem pediu para voltar. */
export async function mudarSituacao(brandId: number, id: number, volta: boolean): Promise<Result> {
  return agir(false, async () => {
    const [c] = await db
      .update(emContacts)
      .set({ status: volta ? "ativo" : "descadastrado", statusAt: new Date(), updatedAt: new Date() })
      .where(and(eq(emContacts.id, numero.parse(id)), eq(emContacts.brandId, numero.parse(brandId)), eq(emContacts.status, volta ? "descadastrado" : "ativo")))
      .returning({ id: emContacts.id });
    if (!c) throw new EmailError("Não dá para mudar a situação deste contato.");
    return [volta ? "Voltou para a lista." : "Saiu da lista. Não recebe mais desta marca."];
  });
}

// ─── segmentos ────────────────────────────────────────────────────────────

export async function salvarSegmento(input: { id?: number; brandId: number; name: string; regras: z.input<typeof regras> }): Promise<Result<{ id: number }>> {
  return agir(false, async (autor) => {
    const d = z.object({ id: numero.optional(), brandId: numero, name: z.string().trim().min(2, "Dê um nome para o segmento.").max(80), regras: regras.min(1, "Escolha pelo menos um filtro.") }).parse(input);
    const v = { name: d.name, rules: d.regras, updatedAt: new Date() };
    const [s] = d.id
      ? await db.update(emSegments).set(v).where(and(eq(emSegments.id, d.id), eq(emSegments.brandId, d.brandId))).returning({ id: emSegments.id })
      : await db.insert(emSegments).values({ ...v, brandId: d.brandId, createdBy: autor }).returning({ id: emSegments.id });
    if (!s) throw new EmailError("Segmento não encontrado.");
    return ["Segmento salvo. Ele se atualiza sozinho.", { id: s.id }];
  });
}

export async function apagarSegmento(brandId: number, id: number): Promise<Result> {
  return agir(false, async () => {
    const usado = await db.select({ t: emCampaigns.title }).from(emCampaigns).where(and(eq(emCampaigns.segmentId, numero.parse(id)), eq(emCampaigns.status, "rascunho")));
    // sem isso, o rascunho passaria a mirar a base toda
    if (usado.length) throw new EmailError(`O rascunho "${usado[0].t}" usa este segmento. Troque o público dele antes.`);
    await db.delete(emSegments).where(and(eq(emSegments.id, id), eq(emSegments.brandId, numero.parse(brandId))));
    return ["Segmento apagado."];
  });
}

export async function contarPublico(brandId: number, segmentId: number | null): Promise<Result<{ total: number; ativos: number }>> {
  return agir(false, async () => {
    if (!segmentId) return ["", await contar(numero.parse(brandId), [])];
    const [s] = await db.select().from(emSegments).where(and(eq(emSegments.id, numero.parse(segmentId)), eq(emSegments.brandId, numero.parse(brandId))));
    if (!s) throw new EmailError("O segmento não existe mais.");
    return ["", await contar(brandId, lerRegras(s.rules))];
  }, false);
}

// ─── campanhas ────────────────────────────────────────────────────────────

export async function criarCampanha(brandId: number, title: string, modelo: string): Promise<Result<{ id: number }>> {
  return agir(false, async (autor) => {
    const m = await acharMarca(numero.parse(brandId));
    const t = z.string().trim().min(2, "Dê um nome para a campanha.").max(120).parse(title);
    const mod = MODELOS.find((x) => x.key === modelo) ?? MODELOS[0];
    const agora = new Date();
    const [c] = await db.insert(emCampaigns).values({ brandId: m.id, title: t, blocks: mod.blocks(), createdBy: autor, createdAt: agora, updatedAt: agora }).returning({ id: emCampaigns.id });
    return ["", { id: c.id }];
  });
}

export async function duplicarCampanha(id: number): Promise<Result<{ id: number }>> {
  return agir(false, async (autor) => {
    const [c] = await db.select().from(emCampaigns).where(eq(emCampaigns.id, numero.parse(id)));
    if (!c) throw new EmailError("Campanha não encontrada.");
    const agora = new Date();
    const [n] = await db
      .insert(emCampaigns)
      .values({ brandId: c.brandId, title: `${c.title} (cópia)`.slice(0, 120), subject: c.subject, preheader: c.preheader, blocks: c.blocks, segmentId: c.segmentId, createdBy: autor, createdAt: agora, updatedAt: agora })
      .returning({ id: emCampaigns.id });
    return ["", { id: n.id }];
  });
}

const campanhaInput = z.object({
  id: numero,
  title: z.string().trim().min(1, "Dê um nome para a campanha.").max(120),
  subject: z.string().max(200),
  preheader: z.string().max(200),
  blocks: blocos,
  segmentId: numero.nullable(),
});
/** Salva sozinho enquanto a pessoa escreve. Só rascunho muda. */
export async function salvarCampanha(input: z.input<typeof campanhaInput>): Promise<Result> {
  return agir(false, async () => {
    const { id, ...d } = campanhaInput.parse(input);
    const [c] = await db.select().from(emCampaigns).where(eq(emCampaigns.id, id));
    if (!c) throw new EmailError("Campanha não encontrada.");
    if (d.segmentId) {
      const [s] = await db.select({ id: emSegments.id }).from(emSegments).where(and(eq(emSegments.id, d.segmentId), eq(emSegments.brandId, c.brandId)));
      if (!s) throw new EmailError("O segmento não é desta marca.");
    }
    const [ok] = await db.update(emCampaigns).set({ ...d, updatedAt: new Date() }).where(and(eq(emCampaigns.id, id), eq(emCampaigns.status, "rascunho"))).returning({ id: emCampaigns.id });
    if (!ok) throw new EmailError("Esta campanha já saiu do rascunho.");
    return ["Salvo"];
  }, false);
}

export async function apagarCampanha(id: number): Promise<Result> {
  return agir(false, async () => {
    const [c] = await db.delete(emCampaigns).where(and(eq(emCampaigns.id, numero.parse(id)), eq(emCampaigns.status, "rascunho"))).returning({ id: emCampaigns.id });
    if (!c) throw new EmailError("Só dá para apagar rascunho.");
    return ["Rascunho apagado."];
  });
}

export async function enviarTeste(id: number, para: string): Promise<Result> {
  return agir(false, async (autor) => {
    const email = z.string().trim().toLowerCase().regex(EMAIL_OK, "Confira o e-mail do teste.").parse(para);
    const [c] = await db.select().from(emCampaigns).where(eq(emCampaigns.id, numero.parse(id)));
    if (!c) throw new EmailError("Campanha não encontrada.");
    const m = await acharMarca(c.brandId);
    const falta = faltaNaMarca(m);
    if (falta.length) throw new EmailError(falta[0]);
    if (!c.subject.trim()) throw new EmailError("Escreva o assunto antes do teste.");
    const msg = mensagem(m, c, { email, name: autor, organization: m.name, city: null }, "teste", "teste");
    delete msg.headers;
    await resend.enviarUm(chaveDa(m), { ...msg, subject: `[Teste] ${msg.subject}` }, `teste-${randomBytes(12).toString("hex")}`);
    await db.update(emBrands).set({ testedAt: new Date() }).where(eq(emBrands.id, m.id));
    return [`Teste enviado para ${email}.`];
  });
}

export async function enviarCampanha(id: number, quando: string | null): Promise<Result<{ total: number }>> {
  return agir(false, async (autor) => {
    const em = quando ? z.iso.datetime({ offset: true, error: "Confira a data e a hora." }).parse(quando) : null;
    const total = await enfileirar(numero.parse(id), em ? new Date(em) : null, autor);
    // começa já; a tela da campanha continua de onde parar
    after(() => processar(id, 45_000).catch((e) => console.error("[email] fila", e instanceof Error ? e.message : e)));
    return ["", { total }];
  });
}

export async function continuarEnvio(id: number): Promise<Result<{ restam: number }>> {
  return agir(false, async () => ["", await processar(numero.parse(id), 40_000)]);
}

export async function retomarCampanha(id: number): Promise<Result> {
  return agir(false, async () => {
    const [c] = await db
      .update(emCampaigns)
      .set({ status: "enviando", statusNote: null })
      .where(and(eq(emCampaigns.id, numero.parse(id)), eq(emCampaigns.status, "parada"), sql`(${emCampaigns.scheduledAt} is null or ${emCampaigns.statusNote} is distinct from 'Cancelando o agendamento.')`))
      .returning({ id: emCampaigns.id });
    if (!c) throw new EmailError("Esta campanha não está parada.");
    return ["Continuando o envio."];
  });
}

export async function desmarcarCampanha(id: number): Promise<Result<{ restam: number }>> {
  return agir(false, async () => {
    const r = await cancelarAgendada(numero.parse(id), 40_000);
    return [r.restam ? `Ainda faltam ${r.restam}. Clique de novo para terminar.` : "Agendamento cancelado. Ninguém vai receber.", r];
  });
}

export type BlocoInput = z.infer<typeof bloco>;
