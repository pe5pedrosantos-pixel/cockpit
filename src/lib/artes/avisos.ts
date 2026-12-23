/** E-mails da área do cliente: convite, senha, arte nova e lembretes. Sai pelo Resend da marca Pedro Santos. */
import "server-only";
import { createHash } from "node:crypto";
import { and, desc, eq, gt, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { emBrands, paClients, paNotices, paPeople, paPieces, paVersions, type PaPerson } from "@/lib/db/schema";
import { abrir } from "@/lib/email/cofre";
import { dominioEnvia, enviarUm, type Registro } from "@/lib/email/resend";
import { novoLink } from "./acesso";
import { diaSemana, diasEntre, hojeSP, prazo, primeiroNome } from "./regras";
import { ArtesError, type Autor } from "./servico";

export const URL_ARTES = () => process.env.ARTES_URL?.replace(/\/$/, "") || "https://aprovacao.pe5antos.com";

/** Quem envia: a marca do Pedro, com domínio verificado. */
async function remetente() {
  const marcas = await db.select().from(emBrands).where(and(eq(emBrands.isActive, true), eq(emBrands.provider, "resend"), isNotNull(emBrands.apiKeyEnc)));
  const m = marcas.find((x) => x.domain?.endsWith("pe5antos.com") && dominioEnvia(x.domainStatus, x.domainRecords as Registro[] | null));
  const chave = m ? abrir(m.apiKeyEnc) : null;
  return m && chave ? { chave, de: `artes@${m.domain}`, responder: m.replyTo ?? undefined } : null;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

interface Corpo {
  titulo: string;
  abertura: string;
  itens?: { titulo: string; detalhe: string }[];
  botao: string;
  link: string;
  rodape?: string;
}
function montar(c: Corpo) {
  const f = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif";
  const itens = (c.itens ?? [])
    .map((i) => `<tr><td style="padding:14px 0;border-top:1px solid #e4e4de;${f};font-size:16px;line-height:1.35;color:#15161a"><b>${esc(i.titulo)}</b><br><span style="color:#5c5d64">${esc(i.detalhe)}</span></td></tr>`)
    .join("");
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"></head><body style="margin:0;background:#ececE8"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ececE8"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px"><tr><td style="background:#ffc43a;border-radius:24px 24px 0 0;padding:28px 28px 32px;${f};color:#15161a"><div style="font-size:15px;font-weight:700">PE5 Artes</div><div style="font-size:32px;line-height:1.08;font-weight:800;letter-spacing:-1px;padding-top:20px">${esc(c.titulo)}</div></td></tr><tr><td style="background:#ffffff;border-radius:0 0 24px 24px;padding:26px 28px 30px"><p style="margin:0 0 16px;${f};font-size:17px;line-height:1.5;color:#15161a">${esc(c.abertura)}</p>${itens ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:16px">${itens}</table>` : ""}<a href="${esc(c.link)}" style="display:inline-block;background:#15161a;color:#ffffff;text-decoration:none;border-radius:14px;padding:15px 24px;${f};font-size:16px;font-weight:700">${esc(c.botao)}</a>${c.rodape ? `<p style="margin:20px 0 0;${f};font-size:14px;line-height:1.5;color:#5c5d64">${esc(c.rodape)}</p>` : ""}</td></tr></table></td></tr></table></body></html>`;
  const text = [c.titulo, "", c.abertura, "", ...(c.itens ?? []).map((i) => `- ${i.titulo} (${i.detalhe})`), "", `${c.botao}: ${c.link}`, ...(c.rodape ? ["", c.rodape] : [])].join("\n");
  return { html, text };
}

type Tipo = "nova_arte" | "lembrete" | "manual" | "convite" | "senha";
type Arte = { id: string; versaoId: string; titulo: string; data: string | null };

/** Reserva o aviso no banco (chave única) e envia. true se saiu. */
async function mandar(p: PaPerson, tipo: Tipo, assunto: string, corpo: Corpo, dedupe: string, artes: Arte[] = []): Promise<boolean> {
  const r = await remetente();
  if (!r) return false;
  const [n] = await db
    .insert(paNotices)
    .values({ clientId: p.clientId, personId: p.id, email: p.email, name: p.name, kind: tipo, dedupe, subject: assunto, pieces: artes.map((a) => ({ id: a.id, versao: a.versaoId, titulo: a.titulo })) })
    .onConflictDoUpdate({ target: paNotices.dedupe, set: { status: "na_fila", error: null }, setWhere: eq(paNotices.status, "falhou") })
    .returning({ id: paNotices.id });
  if (!n) return false;
  try {
    await enviarUm(r.chave, { from: `"PE5 Artes" <${r.de}>`, to: [p.email], ...(r.responder && { reply_to: r.responder }), subject: assunto, ...montar(corpo) }, `artes-${n.id}-${createHash("sha256").update(dedupe).digest("hex").slice(0, 16)}`);
    await db.update(paNotices).set({ status: "enviado" }).where(eq(paNotices.id, n.id));
    return true;
  } catch (e) {
    const erro = e instanceof Error ? e.message.slice(0, 300) : "O envio falhou.";
    await db.update(paNotices).set({ status: "falhou", error: erro }).where(eq(paNotices.id, n.id));
    return false;
  }
}

/** Artes que esperam o cliente agora. */
async function esperando(clienteId?: string): Promise<(Arte & { clienteId: string; em: Date | null })[]> {
  const l = await db
    .selectDistinctOn([paPieces.id], { id: paPieces.id, clienteId: paPieces.clientId, titulo: paPieces.title, data: paPieces.pubDate, versaoId: paVersions.id, em: paVersions.teamAt })
    .from(paPieces)
    .innerJoin(paVersions, and(eq(paVersions.pieceId, paPieces.id), eq(paVersions.teamDecision, "aprovado")))
    .where(and(eq(paPieces.status, "aprovacao"), clienteId ? eq(paPieces.clientId, clienteId) : undefined))
    .orderBy(paPieces.id, desc(paVersions.n));
  return l.sort((a, b) => (a.data ?? "9999").localeCompare(b.data ?? "9999"));
}

const corpoDasArtes = (p: PaPerson, artes: Arte[], hoje: string, abertura: string): Corpo => ({
  titulo: artes.length === 1 ? "1 arte para aprovar" : `${artes.length} artes para aprovar`,
  abertura: `${primeiroNome(p.name)}, ${abertura}`,
  itens: artes.map((a) => ({ titulo: a.titulo, detalhe: a.data ? `${prazo(a.data, hoje).texto}, ${diaSemana(a.data)}` : "Sem data" })),
  botao: "Ver e responder",
  link: `${URL_ARTES()}/artes`,
  rodape: p.passwordHash ? undefined : "Ainda não criou a sua senha? Use o link do convite, ou toque em “Esqueci a senha” na entrada.",
});

const ligados = (clienteId?: string) =>
  db
    .select({ p: paPeople })
    .from(paPeople)
    .innerJoin(paClients, eq(paClients.id, paPeople.clientId))
    .where(and(eq(paPeople.isActive, true), eq(paClients.isActive, true), eq(paClients.notices, true), clienteId ? eq(paClients.id, clienteId) : undefined))
    .then((l) => l.map((x) => x.p));

/** Um e-mail por pessoa com todas as artes que ela ainda não foi avisada que chegaram. */
export async function avisarChegadas(clienteId?: string) {
  const artes = await esperando(clienteId);
  if (artes.length === 0) return;
  const hoje = hojeSP();
  for (const p of await ligados(clienteId)) {
    const ja = await db.select({ x: paNotices.pieces }).from(paNotices).where(and(eq(paNotices.personId, p.id), eq(paNotices.kind, "nova_arte"), inArray(paNotices.status, ["na_fila", "enviado"])));
    const vistas = new Set(ja.flatMap((n) => (n.x as { versao?: string }[]).map((a) => a.versao)));
    const novas = artes.filter((a) => a.clienteId === p.clientId && !vistas.has(a.versaoId));
    if (novas.length === 0) continue;
    await mandar(
      p,
      "nova_arte",
      novas.length === 1 ? `Arte nova para aprovar: ${novas[0].titulo}` : `${novas.length} artes novas para aprovar`,
      corpoDasArtes(p, novas, hoje, novas.length === 1 ? "chegou uma arte nova para você ver." : "chegaram artes novas para você ver."),
      `nova:${p.id}:${novas.map((a) => a.versaoId).sort().join(",")}`,
      novas
    );
  }
}

/** Espera a equipe terminar de aprovar e manda tudo num e-mail só. A última aprovação é quem envia. */
export async function avisarDepois(clientes: string[]) {
  const espera = Number(process.env.ARTES_ESPERA_S ?? 90) * 1000;
  await new Promise((r) => setTimeout(r, espera));
  for (const c of clientes) {
    const ultima = Math.max(...(await esperando(c)).map((a) => a.em?.getTime() ?? 0), 0);
    if (Date.now() - ultima < espera - 1000) continue;
    await avisarChegadas(c).catch((e) => console.error("[artes] aviso", c, e instanceof Error ? e.message : e));
  }
}

/** Uma vez por dia: chegada que escapou e lembrete a 5, 3 e 1 dia da publicação. */
export async function rotinaDiaria() {
  await avisarChegadas();
  const hoje = hojeSP();
  const artes = (await esperando()).filter((a) => a.data && diasEntre(hoje, a.data) >= 0);
  for (const p of await ligados()) {
    const minhas = artes.filter((a) => a.clienteId === p.clientId);
    if (!minhas.some((a) => [5, 3, 1].includes(diasEntre(hoje, a.data!)))) continue;
    const dias = Math.min(...minhas.map((a) => diasEntre(hoje, a.data!)));
    const quando = dias === 0 ? "Sai hoje" : dias === 1 ? "Sai amanhã" : `Faltam ${dias} dias`;
    await mandar(p, "lembrete", `${quando}: ${minhas.length === 1 ? "1 arte espera" : `${minhas.length} artes esperam`} você`, corpoDasArtes(p, minhas, hoje, minhas.length === 1 ? "esta arte ainda espera a sua resposta." : "estas artes ainda esperam a sua resposta."), `lembrete:${p.id}:${hoje}`, minhas);
  }
}

// ─── comandados pelo cockpit ──────────────────────────────────────────────

export async function getAvisos() {
  const [r, clientes, pessoas, envios] = await Promise.all([
    remetente(),
    db.select().from(paClients).where(eq(paClients.isActive, true)).orderBy(paClients.sort, paClients.name),
    db.select().from(paPeople).orderBy(paPeople.name),
    db.select().from(paNotices).orderBy(desc(paNotices.createdAt)).limit(50),
  ]);
  return {
    email_pronto: r !== null,
    remetente: r?.de ?? null,
    clientes: clientes.map((c) => ({
      id: c.id,
      nome: c.name,
      ligado: c.notices,
      pessoas: pessoas.filter((p) => p.clientId === c.id).map((p) => ({ nome: p.name, email: p.email, ativo: p.isActive, tem_senha: p.passwordHash !== null })),
    })),
    envios: envios.map((e) => ({
      id: String(e.id),
      cliente_id: e.clientId,
      pessoa: e.name,
      tipo: e.kind,
      assunto: e.subject,
      artes: (e.pieces as { titulo?: string }[]).flatMap((a) => (a.titulo ? [a.titulo] : [])),
      situacao: e.status,
      erro: e.error,
      criado_em: e.createdAt.toISOString(),
    })),
  };
}
export type AvisosArtes = Awaited<ReturnType<typeof getAvisos>>;

export async function ligarAvisos(d: { cliente_id: string; ligado: boolean } & Autor) {
  await db.update(paClients).set({ notices: d.ligado, updatedAt: new Date() }).where(eq(paClients.id, d.cliente_id));
}

/** Lembrete na hora, no máximo um por pessoa por hora. Vale mesmo com os avisos desligados. */
export async function lembrarCliente(d: { cliente_id: string; entrega_id?: string } & Autor): Promise<number> {
  if (!(await remetente())) throw new ArtesError("Os e-mails ainda não foram configurados.");
  const artes = (await esperando(d.cliente_id)).filter((a) => !d.entrega_id || a.id === d.entrega_id);
  if (artes.length === 0) return 0;
  const pessoas = await db.select().from(paPeople).where(and(eq(paPeople.clientId, d.cliente_id), eq(paPeople.isActive, true)));
  let n = 0;
  for (const p of pessoas) {
    const [recente] = await db
      .select({ id: paNotices.id })
      .from(paNotices)
      .where(and(eq(paNotices.personId, p.id), eq(paNotices.kind, "manual"), eq(paNotices.status, "enviado"), gt(paNotices.createdAt, sql`now() - interval '1 hour'`)));
    if (recente) continue;
    const ok = await mandar(p, "manual", artes.length === 1 ? "1 arte espera a sua resposta" : `${artes.length} artes esperam a sua resposta`, corpoDasArtes(p, artes, hojeSP(), artes.length === 1 ? "esta arte ainda espera a sua resposta." : "estas artes ainda esperam a sua resposta."), `manual:${p.id}:${Math.floor(Date.now() / 60_000)}`, artes);
    if (ok) n++;
  }
  return n;
}

const linkDe = (token: string) => `${URL_ARTES()}/artes/senha/${token}`;

export async function criarAcessoCliente(d: { cliente_id: string; nome: string; email: string } & Autor) {
  const [c] = await db.select().from(paClients).where(and(eq(paClients.id, d.cliente_id), eq(paClients.isActive, true)));
  if (!c) throw new ArtesError("Cliente não encontrado.");
  const [antes] = await db.select().from(paPeople).where(eq(paPeople.email, d.email));
  if (antes && antes.clientId !== c.id) throw new ArtesError("Este e-mail já é o acesso de outro cliente.");
  const [p] = await db
    .insert(paPeople)
    .values({ clientId: c.id, email: d.email, name: d.nome })
    .onConflictDoUpdate({ target: paPeople.email, set: { name: d.nome, isActive: true }, setWhere: eq(paPeople.clientId, c.id) })
    .returning();
  if (!p) throw new ArtesError("Este e-mail já é o acesso de outro cliente.");
  const { token, expira } = await novoLink(p.id, 7 * 24);
  const link = linkDe(token);
  const email_enviado = await mandar(
    p,
    "convite",
    `Seu acesso às artes da ${c.name}`,
    { titulo: `As artes da ${c.name} ficam aqui`, abertura: `${primeiroNome(p.name)}, este é o seu acesso. Crie uma senha e você já vê as artes, aprova ou pede mudança por texto ou áudio.`, botao: "Criar minha senha", link, rodape: "O link é só seu, vale 7 dias e funciona uma vez." },
    `convite:${p.id}:${expira.getTime()}`
  );
  return { link, expira_em: expira.toISOString(), email_enviado };
}

export async function desativarAcessoCliente(d: { email: string } & Autor) {
  const r = await db
    .update(paPeople)
    .set({ isActive: false, linkHash: null, linkExpiresAt: null, sessionVersion: sql`${paPeople.sessionVersion} + 1` })
    .where(eq(paPeople.email, d.email.toLowerCase()))
    .returning({ id: paPeople.id });
  if (r.length === 0) throw new ArtesError("Acesso não encontrado.");
}

/** Esqueci a senha. Nunca conta se o e-mail existe. No máximo um a cada 5 minutos. */
export async function pedirSenhaNova(email: string) {
  const [p] = await db.select().from(paPeople).where(and(eq(paPeople.email, email.trim().toLowerCase()), eq(paPeople.isActive, true)));
  if (!p || !(await remetente())) return;
  const [recente] = await db.select({ id: paNotices.id }).from(paNotices).where(and(eq(paNotices.personId, p.id), eq(paNotices.kind, "senha"), gt(paNotices.createdAt, sql`now() - interval '5 minutes'`)));
  if (recente) return;
  const { token, expira } = await novoLink(p.id, 2);
  await mandar(p, "senha", "Crie uma senha nova", { titulo: "Crie uma senha nova", abertura: `${primeiroNome(p.name)}, use o botão abaixo para criar outra senha.`, botao: "Criar senha", link: linkDe(token), rodape: "O link vale 2 horas. Se não foi você que pediu, é só ignorar." }, `senha:${p.id}:${expira.getTime()}`);
}
