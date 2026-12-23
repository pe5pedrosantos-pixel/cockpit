import "server-only";
import { randomBytes } from "node:crypto";
import { and, eq, inArray, sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db";
import { emBrands, emCampaigns, emContacts, emEvents, emSegments, emSends, type EmBrand, type EmCampaign, type EmContact } from "@/lib/db/schema";
import { abrir } from "./cofre";
import { montarEmail } from "./render";
import * as resend from "./resend";
import { blocos, conferir, regras as regrasSchema, VAZIO, type Regra } from "./tipos";

export class EmailError extends Error {}

export const URL_PUBLICA = () => (process.env.APP_URL?.replace(/\/$/, "") || "https://cockpit.pe5antos.com");
export const novoToken = () => randomBytes(18).toString("base64url");

/** A migração 0009 já rodou? Antes dela a tela explica, em vez de quebrar. */
export async function emailPronto(): Promise<boolean> {
  const r = await db.execute(sql`select to_regclass('public.em_events') is not null as ok`);
  return r.rows[0]?.ok === true;
}

export const listarMarcas = () => db.select().from(emBrands).where(eq(emBrands.isActive, true)).orderBy(emBrands.id);

export async function acharMarca(id: number): Promise<EmBrand> {
  const [m] = await db.select().from(emBrands).where(eq(emBrands.id, id));
  if (!m) throw new EmailError("Marca não encontrada.");
  return m;
}

/** O que ainda falta para a marca poder enviar. */
export function faltaNaMarca(m: EmBrand): string[] {
  if (m.provider === "rd") return ["As campanhas desta marca são feitas no RD Marketing."];
  if (m.provider === "sendgrid") return ["O envio pelo SendGrid ainda não foi ligado no cockpit."];
  if (m.provider !== "resend") return ["Escolha a plataforma de envio."];
  const f: string[] = [];
  if (!m.apiKeyEnc) f.push("Cole a chave do Resend.");
  if (!m.domainId) f.push("Escolha o domínio de envio.");
  else if (!resend.dominioEnvia(m.domainStatus, m.domainRecords as resend.Registro[] | null)) f.push("Falta o domínio ser verificado.");
  if (m.apiKeyEnc && !m.webhookSecretEnc) f.push("Falta ligar o retorno de resultados.");
  if (!m.fromName?.trim() || !m.fromLocal?.trim()) f.push("Preencha o remetente.");
  if (!m.replyTo?.trim()) f.push("Preencha o e-mail que recebe as respostas.");
  return f;
}

// ─── contatos e segmentos ─────────────────────────────────────────────────

const lista = (v: string[]) => sql.join(v.map((x) => sql`${x.toLowerCase()}`), sql`, `);

/** Regras do segmento viram condição no banco. Tudo por parâmetro. */
export function condicao(brandId: number, rs: Regra[]): SQL {
  const partes: SQL[] = [sql`${emContacts.brandId} = ${brandId}`];
  for (const r of rs) {
    if (r.campo === "comportamento") {
      const corte = sql`now() - make_interval(days => ${r.dias ?? 90}::int)`;
      const c = {
        abriu: sql`${emContacts.lastOpenedAt} >= ${corte}`,
        clicou: sql`${emContacts.lastClickedAt} >= ${corte}`,
        parado: sql`${emContacts.lastSentAt} is not null and coalesce(${emContacts.lastOpenedAt}, '-infinity') < ${corte}`,
        novo: sql`${emContacts.createdAt} >= ${corte}`,
        nunca: sql`${emContacts.lastSentAt} is null`,
      }[r.valores[0] ?? ""];
      if (c) partes.push(sql`(${c})`);
      continue;
    }
    if (r.valores.length === 0) continue;
    const comVazio = r.valores.includes(VAZIO);
    const cheios = r.valores.filter((v) => v !== VAZIO);
    const ou: SQL[] = [];
    if (r.campo === "tag") {
      if (comVazio) ou.push(sql`cardinality(${emContacts.tags}) = 0`);
      if (cheios.length) ou.push(sql`exists (select 1 from unnest(${emContacts.tags}) t where lower(t) in (${lista(cheios)}))`);
    } else {
      const col = { uf: emContacts.uf, city: emContacts.city, area: emContacts.area, seniority: emContacts.seniority, relation: emContacts.relation }[r.campo];
      if (comVazio) ou.push(sql`coalesce(${col}, '') = ''`);
      if (cheios.length) ou.push(sql`lower(coalesce(${col}, '')) in (${lista(cheios)})`);
    }
    const junto = sql`(${sql.join(ou, sql` or `)})`;
    partes.push(r.op === "nao" ? sql`not ${junto}` : junto);
  }
  return sql.join(partes, sql` and `);
}

export const lerRegras = (v: unknown): Regra[] => regrasSchema.safeParse(v).data ?? [];
export const lerBlocos = (v: unknown) => blocos.safeParse(v).data ?? [];

export async function contar(brandId: number, rs: Regra[]) {
  const r = await db.execute(
    sql`select count(*)::int as total, count(*) filter (where ${emContacts.status} = 'ativo')::int as ativos from ${emContacts} where ${condicao(brandId, rs)}`
  );
  return { total: Number(r.rows[0]?.total ?? 0), ativos: Number(r.rows[0]?.ativos ?? 0) };
}

export async function valoresDosCampos(brandId: number) {
  const r = await db.execute(sql`
    select campo, valor, count(*)::int as n from (
      select 'uf' campo, uf valor from em_contacts where brand_id = ${brandId}
      union all select 'city', city from em_contacts where brand_id = ${brandId}
      union all select 'area', area from em_contacts where brand_id = ${brandId}
      union all select 'seniority', seniority from em_contacts where brand_id = ${brandId}
      union all select 'relation', relation from em_contacts where brand_id = ${brandId}
      union all select 'tag', t from em_contacts, unnest(tags) t where brand_id = ${brandId}
    ) x where coalesce(valor, '') <> '' group by 1, 2 order by 3 desc, 2 limit 600`);
  const out: Record<string, { valor: string; n: number }[]> = {};
  for (const l of r.rows) (out[String(l.campo)] ??= []).push({ valor: String(l.valor), n: Number(l.n) });
  return out;
}

// ─── limites e freio ──────────────────────────────────────────────────────

export async function enviadosHoje(brandId: number): Promise<number> {
  // o dia do Resend vira à meia-noite UTC
  const r = await db.execute(sql`
    select count(*)::int as n from em_sends where brand_id = ${brandId} and (
      sent_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc' and status not in ('agendado', 'cancelado', 'falhou'))`);
  return Number(r.rows[0]?.n ?? 0);
}

/**
 * Para a marca antes que a plataforma encerre a conta. Limites do Resend:
 * 4% de devoluções e 0,08% de reclamações. Em base pequena um caso isolado
 * estoura a porcentagem, então o freio pede também um mínimo de casos.
 */
export async function saude(brandId: number) {
  const r = await db.execute(sql`
    select count(*) filter (where status not in ('fila', 'enviando', 'agendado', 'falhou', 'cancelado'))::int as enviados,
           count(*) filter (where status = 'devolvido')::int as devolvidos,
           count(*) filter (where status = 'reclamou')::int as reclamacoes
    from em_sends where brand_id = ${brandId} and sent_at >= now() - interval '30 days'`);
  const l = r.rows[0] ?? {};
  const enviados = Number(l.enviados ?? 0);
  const devolvidos = Number(l.devolvidos ?? 0);
  const reclamacoes = Number(l.reclamacoes ?? 0);
  return { enviados, devolvidos, reclamacoes, pDevolvidos: enviados ? devolvidos / enviados : 0, pReclamacoes: enviados ? reclamacoes / enviados : 0 };
}

async function frear(brandId: number) {
  const s = await saude(brandId);
  const motivo =
    s.reclamacoes >= 2 && s.pReclamacoes > 0.0008
      ? `${s.reclamacoes} pessoas marcaram como spam nos últimos 30 dias.`
      : s.devolvidos >= 3 && s.pDevolvidos > 0.04
        ? `${s.devolvidos} e-mails voltaram nos últimos 30 dias, mais de 4% do total.`
        : null;
  if (motivo)
    await db.update(emBrands).set({ paused: true, pauseReason: motivo, updatedAt: new Date() }).where(and(eq(emBrands.id, brandId), eq(emBrands.paused, false)));
}

// ─── envio ────────────────────────────────────────────────────────────────

const linksDeSaida = (token: string) => ({
  pagina: `${URL_PUBLICA()}/sair/${token}`,
  umClique: `${URL_PUBLICA()}/api/email/sair/${token}`,
});

export function mensagem(
  m: EmBrand,
  c: Pick<EmCampaign, "subject" | "preheader" | "blocks">,
  para: Pick<EmContact, "email" | "name" | "organization" | "city">,
  token: string,
  envio: string,
  agendadoPara?: Date | null
): resend.Mensagem {
  const sair = linksDeSaida(token);
  const e = montarEmail({ marca: m, subject: c.subject, preheader: c.preheader, blocks: lerBlocos(c.blocks), para, linkSair: sair.pagina });
  const nome = (m.fromName ?? m.name).replace(/["<>\r\n]/g, "").trim();
  return {
    from: `"${nome}" <${m.fromLocal}@${m.domain}>`,
    to: [para.email],
    ...(m.replyTo && { reply_to: m.replyTo }),
    subject: e.subject,
    html: e.html,
    text: e.text,
    headers: { "List-Unsubscribe": `<${sair.umClique}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    tags: [{ name: "envio", value: envio }],
    ...(agendadoPara && { scheduled_at: agendadoPara.toISOString() }),
  };
}

/** Confere tudo e coloca o público na fila. Só um clique consegue passar daqui. */
export async function enfileirar(campaignId: number, quando: Date | null, autor: string): Promise<number> {
  const [c] = await db.select().from(emCampaigns).where(eq(emCampaigns.id, campaignId));
  if (!c) throw new EmailError("Campanha não encontrada.");
  const m = await acharMarca(c.brandId);
  if (m.paused) throw new EmailError(`Os envios desta marca estão parados: ${m.pauseReason ?? "motivo não informado"}`);
  const falta = faltaNaMarca(m);
  if (falta.length) throw new EmailError(falta[0]);
  const grave = conferir({ subject: c.subject, preheader: c.preheader, blocks: lerBlocos(c.blocks) }).find((f) => f.grave);
  if (grave) throw new EmailError(grave.texto);
  if (quando) {
    const em = quando.getTime() - Date.now();
    if (em < 5 * 60_000) throw new EmailError("Agende para daqui a pelo menos 5 minutos.");
    if (em > 30 * 86_400_000) throw new EmailError("O Resend aceita agendar até 30 dias à frente.");
  }
  let rs: Regra[] = [];
  let publico = "Toda a base";
  if (c.segmentId) {
    const [s] = await db.select().from(emSegments).where(and(eq(emSegments.id, c.segmentId), eq(emSegments.brandId, m.id)));
    if (!s) throw new EmailError("O segmento escolhido não existe mais.");
    rs = lerRegras(s.rules);
    publico = s.name;
  }
  return db.transaction(async (tx) => {
    const [dona] = await tx
      .update(emCampaigns)
      .set({
        status: "enviando", statusNote: null, scheduledAt: quando, sentAt: quando ?? new Date(), audience: publico, approvedBy: autor, updatedAt: new Date(),
      })
      .where(and(eq(emCampaigns.id, c.id), eq(emCampaigns.status, "rascunho"), eq(emCampaigns.updatedAt, c.updatedAt)))
      .returning({ id: emCampaigns.id });
    if (!dona) throw new EmailError("A campanha mudou ou já foi enviada. Recarregue a página.");
    const pessoas = await tx
      .select({ id: emContacts.id, email: emContacts.email })
      .from(emContacts)
      .where(and(condicao(m.id, rs), eq(emContacts.status, "ativo")))
      .orderBy(emContacts.id);
    if (pessoas.length === 0) throw new EmailError("Ninguém neste público pode receber agora.");
    if (!quando) {
      const cabem = m.dailyLimit - (await enviadosHoje(m.id));
      if (pessoas.length > cabem)
        throw new EmailError(`São ${pessoas.length} pessoas e hoje ainda cabem ${Math.max(0, cabem)} no limite da conta. Use um segmento menor ou aumente o plano.`);
    } else if (pessoas.length > m.dailyLimit) {
      throw new EmailError(`São ${pessoas.length} pessoas e o limite da conta é de ${m.dailyLimit} por dia. Use um segmento menor ou aumente o plano.`);
    }
    for (let i = 0; i < pessoas.length; i += 1000)
      await tx.insert(emSends).values(
        pessoas.slice(i, i + 1000).map((p) => ({ brandId: m.id, campaignId: c.id, contactId: p.id, email: p.email, token: novoToken() }))
      );
    return pessoas.length;
  });
}

const dorme = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Esvazia a fila de uma campanha até acabar ou o tempo terminar. Pode rodar
 * em duas janelas ao mesmo tempo: cada uma reserva as próprias linhas. Um lote
 * interrompido é repetido com a mesma chave, e o Resend não manda em dobro.
 */
export async function processar(campaignId: number, prazoMs: number): Promise<{ restam: number }> {
  const fim = Date.now() + prazoMs;
  let tentativas = 0;
  const restantes = async () => {
    const r = await db.execute(sql`select count(*)::int as n from em_sends where campaign_id = ${campaignId} and status in ('fila', 'enviando')`);
    return Number(r.rows[0]?.n ?? 0);
  };
  while (Date.now() < fim) {
    const [c] = await db.select().from(emCampaigns).where(eq(emCampaigns.id, campaignId));
    if (!c || c.status !== "enviando") break;
    const m = await acharMarca(c.brandId);
    const parar = async (nota: string) => {
      await db.update(emCampaigns).set({ status: "parada", statusNote: nota }).where(and(eq(emCampaigns.id, c.id), eq(emCampaigns.status, "enviando")));
    };
    const falta = faltaNaMarca(m);
    if (m.paused) { await parar(m.pauseReason ?? "Envios da marca parados."); break; }
    if (falta.length) { await parar(falta[0]); break; }
    const chave = abrir(m.apiKeyEnc);
    if (!chave) { await parar("A chave do Resend precisa ser colada de novo."); break; }

    // quem saiu da base depois de entrar na fila não recebe
    await db.execute(sql`
      update em_sends s set status = 'cancelado', error = 'Saiu da base antes do envio'
      where s.campaign_id = ${c.id} and s.status = 'fila'
        and not exists (select 1 from em_contacts x where x.id = s.contact_id and x.status = 'ativo')`);

    // agendar é um pedido por pessoa; mandar agora vai em lotes de 100
    const tamanho = c.scheduledAt ? 1 : 100;
    const lote = `c${c.id}-${randomBytes(9).toString("hex")}`;
    const reservados = await db.transaction(async (tx) => {
      const velho = await tx.execute(sql`
        select batch_key from em_sends where campaign_id = ${c.id} and status = 'enviando' and claimed_at < now() - interval '90 seconds'
        order by id limit 1 for update skip locked`);
      const antigo = velho.rows[0]?.batch_key as string | undefined;
      if (antigo) {
        const r = await tx.execute(sql`
          update em_sends set claimed_at = now() where campaign_id = ${c.id} and batch_key = ${antigo} and status = 'enviando' returning id`);
        return r.rows.map((x) => Number(x.id));
      }
      const r = await tx.execute(sql`
        update em_sends set status = 'enviando', batch_key = ${lote}, claimed_at = now()
        where id in (select id from em_sends where campaign_id = ${c.id} and status = 'fila' order by id limit ${tamanho} for update skip locked) returning id`);
      return r.rows.map((x) => Number(x.id));
    });
    if (reservados.length === 0) break;

    const linhas = await db
      .select({ envio: emSends, pessoa: emContacts })
      .from(emSends)
      .leftJoin(emContacts, eq(emContacts.id, emSends.contactId))
      .where(inArray(emSends.id, reservados))
      .orderBy(emSends.id);
    const chaveLote = linhas[0].envio.batchKey!;
    const agendado = c.scheduledAt && c.scheduledAt.getTime() > Date.now() + 30_000 ? c.scheduledAt : null;
    const msgs = linhas.map(({ envio, pessoa }) =>
      mensagem(m, c, { email: envio.email, name: pessoa?.name ?? null, organization: pessoa?.organization ?? null, city: pessoa?.city ?? null }, envio.token, String(envio.id), agendado)
    );
    try {
      let ids: (string | null)[] = [];
      let erros = new Map<number, string>();
      if (c.scheduledAt) {
        ids = [(await resend.enviarUm(chave, msgs[0], chaveLote)).id];
      } else {
        const r = await resend.enviarLote(chave, msgs, chaveLote);
        erros = new Map((r.errors ?? []).map((e) => [e.index, e.message]));
        const bons = [...r.data];
        ids = msgs.map((_, i) => (erros.has(i) ? null : (bons.shift()?.id ?? null)));
      }
      await db.transaction(async (tx) => {
        for (const [i, { envio }] of linhas.entries()) {
          const id = ids[i];
          // o aviso de "entregue" pode chegar antes desta linha: não volta o status
          await tx
            .update(emSends)
            .set(
              id
                ? { providerId: id, sentAt: agendado ?? new Date(), status: sql`case when ${emSends.status} = 'enviando' then ${agendado ? "agendado" : "enviado"} else ${emSends.status} end` }
                : { status: "falhou", error: (erros.get(i) ?? "O Resend não aceitou este endereço.").slice(0, 300) }
            )
            .where(eq(emSends.id, envio.id));
        }
        const foram = linhas.filter((_, i) => ids[i] && linhas[i].envio.contactId).map((l) => l.envio.contactId!);
        if (foram.length && !agendado) await tx.update(emContacts).set({ lastSentAt: new Date() }).where(inArray(emContacts.id, foram));
      });
      tentativas = 0;
      await dorme(c.scheduledAt ? 130 : 250);
    } catch (e) {
      if (!(e instanceof resend.EnvioError)) throw e;
      if (e.passageiro) {
        // continua reservado: a próxima rodada repete o mesmo lote com a mesma chave
        tentativas++;
        if (tentativas >= 3) break;
        await db.update(emSends).set({ claimedAt: new Date(Date.now() - 120_000) }).where(and(inArray(emSends.id, reservados), eq(emSends.status, "enviando")));
        await dorme(1500 * tentativas);
        continue;
      }
      if (e.codigo === "invalid_idempotent_request") {
        await db.update(emSends).set({ status: "falhou", error: "Envio não confirmado. Não repetimos para não mandar em dobro." }).where(and(inArray(emSends.id, reservados), eq(emSends.status, "enviando")));
        continue;
      }
      // recusa de verdade (chave, cota, domínio): nada saiu, volta para a fila e para
      await db.update(emSends).set({ status: "fila", batchKey: null, claimedAt: null }).where(and(inArray(emSends.id, reservados), eq(emSends.status, "enviando")));
      await parar(e.message);
      break;
    }
  }
  const restam = await restantes();
  if (restam === 0)
    await db.execute(sql`
      update em_campaigns set status = case when scheduled_at > now() then 'agendada' else 'enviada' end, updated_at = now()
      where id = ${campaignId} and status = 'enviando'`);
  return { restam };
}

/** Agendada cuja hora passou vira enviada, e quem recebeu ganha a data. */
export async function virarAgendadas(brandId?: number) {
  const r = await db.execute(sql`
    update em_campaigns set status = 'enviada', updated_at = now()
    where status = 'agendada' and scheduled_at <= now() ${brandId ? sql`and brand_id = ${brandId}` : sql``} returning id`);
  for (const l of r.rows) {
    await db.execute(sql`update em_sends set status = 'enviado' where campaign_id = ${Number(l.id)} and status = 'agendado'`);
    await db.execute(sql`
      update em_contacts x set last_sent_at = greatest(coalesce(x.last_sent_at, '-infinity'), s.sent_at at time zone 'utc')
      from em_sends s where s.contact_id = x.id and s.campaign_id = ${Number(l.id)} and s.status not in ('falhou', 'cancelado')`);
  }
}

/** Desmarca uma campanha agendada, pessoa por pessoa no Resend. */
export async function cancelarAgendada(campaignId: number, prazoMs: number): Promise<{ restam: number }> {
  const [c] = await db.select().from(emCampaigns).where(eq(emCampaigns.id, campaignId));
  if (!c || !["agendada", "enviando", "parada"].includes(c.status) || !c.scheduledAt) throw new EmailError("Esta campanha não está agendada.");
  if (c.scheduledAt.getTime() < Date.now() + 60_000) throw new EmailError("Falta menos de 1 minuto: não dá mais para cancelar.");
  const chave = abrir((await acharMarca(c.brandId)).apiKeyEnc);
  if (!chave) throw new EmailError("A chave do Resend precisa ser colada de novo.");
  await db.update(emCampaigns).set({ status: "parada", statusNote: "Cancelando o agendamento." }).where(eq(emCampaigns.id, c.id));
  await db.update(emSends).set({ status: "cancelado" }).where(and(eq(emSends.campaignId, c.id), eq(emSends.status, "fila")));
  const fim = Date.now() + prazoMs;
  const marcados = await db.select().from(emSends).where(and(eq(emSends.campaignId, c.id), eq(emSends.status, "agendado"))).orderBy(emSends.id);
  let feitos = 0;
  for (const s of marcados) {
    if (Date.now() > fim) break;
    await resend.cancelarEnvio(chave, s.providerId!);
    await db.update(emSends).set({ status: "cancelado" }).where(eq(emSends.id, s.id));
    feitos++;
    await dorme(130);
  }
  const restam = marcados.length - feitos;
  const r = await db.execute(sql`select count(*)::int as n from em_sends where campaign_id = ${c.id} and status = 'enviando'`);
  const presos = Number(r.rows[0]?.n ?? 0);
  if (restam === 0 && presos === 0) await db.update(emCampaigns).set({ status: "cancelada", statusNote: null }).where(eq(emCampaigns.id, c.id));
  return { restam: restam + presos };
}

// ─── descadastro ──────────────────────────────────────────────────────────

export async function acharEnvio(token: string) {
  if (!/^[\w-]{20,40}$/.test(token)) return null;
  const [l] = await db
    .select({ envio: emSends, marca: emBrands, pessoa: emContacts })
    .from(emSends)
    .innerJoin(emBrands, eq(emBrands.id, emSends.brandId))
    .leftJoin(emContacts, eq(emContacts.id, emSends.contactId))
    .where(eq(emSends.token, token));
  return l ?? null;
}

export async function descadastrar(token: string): Promise<boolean> {
  const l = await acharEnvio(token);
  if (!l) return false;
  if (l.pessoa) {
    await db
      .update(emContacts)
      .set({ status: "descadastrado", statusAt: new Date(), updatedAt: new Date() })
      .where(and(eq(emContacts.id, l.pessoa.id), eq(emContacts.status, "ativo")));
    await db.update(emSends).set({ unsubscribedAt: sql`coalesce(${emSends.unsubscribedAt}, now())` }).where(eq(emSends.id, l.envio.id));
    // o que já estava agendado para a pessoa também não sai
    const chave = abrir(l.marca.apiKeyEnc);
    const futuros = await db.select().from(emSends).where(and(eq(emSends.contactId, l.pessoa.id), eq(emSends.status, "agendado")));
    for (const f of futuros) {
      if (!chave || !f.providerId || (f.sentAt && f.sentAt.getTime() < Date.now())) continue;
      await resend
        .cancelarEnvio(chave, f.providerId)
        .then(() => db.update(emSends).set({ status: "cancelado", error: "Saiu da lista antes do envio" }).where(eq(emSends.id, f.id)))
        .catch((e) => console.error("[email] cancelar agendado", e instanceof Error ? e.message : e));
    }
  }
  return true;
}

// ─── resultados (webhook) ─────────────────────────────────────────────────

export interface EventoResend {
  type: string;
  created_at?: string;
  data?: {
    email_id?: string;
    tags?: Record<string, string> | { name: string; value: string }[];
    bounce?: { type?: string; message?: string };
    click?: { link?: string };
    failed?: { reason?: string };
    suppressed?: { message?: string };
  };
}

export async function registrarEvento(m: EmBrand, eventId: string, ev: EventoResend) {
  const tipo = ev.type.replace(/^email\./, "");
  const t = ev.data?.tags;
  const marca = Array.isArray(t) ? t.find((x) => x.name === "envio")?.value : t?.envio;
  const quando = ev.created_at && !Number.isNaN(Date.parse(ev.created_at)) ? new Date(ev.created_at) : new Date();
  const mexeu = await db.transaction(async (tx) => {
    const alvo =
      marca && /^\d{1,9}$/.test(marca)
        ? eq(emSends.id, Number(marca))
        : ev.data?.email_id
          ? eq(emSends.providerId, ev.data.email_id)
          : null;
    // e-mail de teste e envio de fora do cockpit não têm linha aqui
    if (!alvo) return false;
    const [s] = await tx.select().from(emSends).where(and(alvo, eq(emSends.brandId, m.id))).for("update");
    if (!s) return false;
    const [novo] = await tx
      .insert(emEvents)
      .values({ eventId, brandId: m.id, sendId: s.id, type: tipo, url: ev.data?.click?.link?.slice(0, 1000) ?? null, at: quando })
      .onConflictDoNothing()
      .returning({ id: emEvents.id });
    if (!novo) return false;
    const emAberto = ["fila", "enviando", "agendado", "enviado"].includes(s.status);
    const abriu = { openedAt: s.openedAt ?? quando, deliveredAt: s.deliveredAt ?? quando };
    const set: Partial<typeof emSends.$inferInsert> = {};
    const contato: Partial<typeof emContacts.$inferInsert> = {};
    if (tipo === "sent" && s.status === "agendado") {
      Object.assign(set, { status: "enviado", sentAt: quando });
      contato.lastSentAt = quando;
    }
    if (tipo === "delivered") Object.assign(set, { deliveredAt: s.deliveredAt ?? quando }, emAberto && { status: "entregue" });
    if (tipo === "opened") {
      Object.assign(set, abriu, { openCount: s.openCount + 1 }, emAberto && { status: "entregue" });
      contato.lastOpenedAt = quando;
    }
    if (tipo === "clicked") {
      Object.assign(set, abriu, { clickedAt: s.clickedAt ?? quando, clickCount: s.clickCount + 1 }, emAberto && { status: "entregue" });
      contato.lastOpenedAt = quando;
      contato.lastClickedAt = quando;
    }
    if (tipo === "bounced" || tipo === "suppressed") {
      Object.assign(set, { status: "devolvido", error: (ev.data?.bounce?.message ?? ev.data?.suppressed?.message ?? "Endereço bloqueado").slice(0, 300) });
      if (tipo === "suppressed" || ev.data?.bounce?.type === "Permanent") Object.assign(contato, { status: "devolvido", statusAt: quando });
    }
    if (tipo === "complained") {
      set.status = "reclamou";
      Object.assign(contato, { status: "reclamou", statusAt: quando });
    }
    if (tipo === "failed") Object.assign(set, { status: "falhou", error: (ev.data?.failed?.reason ?? "O envio falhou").slice(0, 300) });
    if (Object.keys(set).length) await tx.update(emSends).set({ ...set, providerId: s.providerId ?? ev.data?.email_id ?? null }).where(eq(emSends.id, s.id));
    if (s.contactId && Object.keys(contato).length) await tx.update(emContacts).set(contato).where(eq(emContacts.id, s.contactId));
    return tipo === "bounced" || tipo === "complained" || tipo === "suppressed";
  });
  if (mexeu) await frear(m.id);
}

// ─── números das campanhas ────────────────────────────────────────────────

export interface Numeros {
  total: number; enviados: number; entregues: number; abriram: number; clicaram: number; sairam: number; devolvidos: number; reclamacoes: number; falhas: number; fila: number; agendados: number;
}
const CONTA = sql`
  count(*)::int as total,
  count(*) filter (where status not in ('fila', 'enviando', 'agendado', 'falhou', 'cancelado'))::int as enviados,
  count(*) filter (where delivered_at is not null and status <> 'devolvido')::int as entregues,
  count(*) filter (where opened_at is not null)::int as abriram,
  count(*) filter (where clicked_at is not null)::int as clicaram,
  count(*) filter (where unsubscribed_at is not null)::int as sairam,
  count(*) filter (where status = 'devolvido')::int as devolvidos,
  count(*) filter (where status = 'reclamou')::int as reclamacoes,
  count(*) filter (where status = 'falhou')::int as falhas,
  count(*) filter (where status in ('fila', 'enviando'))::int as fila,
  count(*) filter (where status = 'agendado')::int as agendados`;
const ZERO: Numeros = { total: 0, enviados: 0, entregues: 0, abriram: 0, clicaram: 0, sairam: 0, devolvidos: 0, reclamacoes: 0, falhas: 0, fila: 0, agendados: 0 };
const ler = (l: Record<string, unknown> | undefined): Numeros =>
  l ? (Object.fromEntries(Object.keys(ZERO).map((k) => [k, Number(l[k] ?? 0)])) as unknown as Numeros) : ZERO;

export async function numerosPorCampanha(brandId: number): Promise<Map<number, Numeros>> {
  const r = await db.execute(sql`select campaign_id, ${CONTA} from em_sends where brand_id = ${brandId} group by 1`);
  return new Map(r.rows.map((l) => [Number(l.campaign_id), ler(l)]));
}
export async function numerosDaCampanha(campaignId: number): Promise<Numeros> {
  return ler((await db.execute(sql`select ${CONTA} from em_sends where campaign_id = ${campaignId}`)).rows[0]);
}
export async function numerosDaMarca(brandId: number, dias: number): Promise<Numeros> {
  return ler((await db.execute(sql`select ${CONTA} from em_sends where brand_id = ${brandId} and sent_at >= now() - make_interval(days => ${dias}::int)`)).rows[0]);
}
export async function linksClicados(campaignId: number) {
  const r = await db.execute(sql`
    select e.url, count(*)::int as cliques, count(distinct e.send_id)::int as pessoas from em_events e
    join em_sends s on s.id = e.send_id where s.campaign_id = ${campaignId} and e.type = 'clicked' and e.url is not null group by 1 order by 3 desc, 2 desc limit 12`);
  return r.rows.map((l) => ({ url: String(l.url), cliques: Number(l.cliques), pessoas: Number(l.pessoas) }));
}
