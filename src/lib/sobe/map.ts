import type { Retrato } from "./client";

/**
 * O espelho local usa números como chave (herança do Pipedrive) e o CRM usa
 * UUID. O número sai do próprio UUID, então é o mesmo a cada sincronização;
 * se dois coincidirem, o segundo anda uma casa.
 */
function numerador() {
  const dono = new Map<number, string>();
  const feito = new Map<string, number>();
  return (uuid: string): number => {
    const ja = feito.get(uuid);
    if (ja !== undefined) return ja;
    let n = (parseInt(uuid.replace(/-/g, "").slice(0, 7), 16) || 0) + 1;
    while (dono.has(n)) n++;
    dono.set(n, uuid);
    feito.set(uuid, n);
    return n;
  };
}

const data = (v?: string | null) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};
/** O funil compara só o dia: guarda a hora de São Paulo (UTC-3) como está no relógio. */
const relogioSP = (v?: string | null) => {
  const d = data(v);
  return d ? new Date(d.getTime() - 3 * 3_600_000) : null;
};

const STATUS: Record<string, string> = { aberto: "open", ganho: "won", perdido: "lost" };
const TIPO: Record<string, string> = {
  ligacao: "call",
  reuniao: "meeting",
  tarefa: "task",
  prazo: "deadline",
};

export function mapear(r: Retrato, syncedAt: Date) {
  const porId = <T extends { id: string }>(l: T[]) => [...l].sort((a, b) => a.id.localeCompare(b.id));
  const nNeg = numerador();
  const nEmp = numerador();
  const nCon = numerador();
  const nAtv = numerador();
  const nRes = numerador();
  const nEtp = numerador();

  const empresas = new Map(r.empresas.map((e) => [e.id, e]));
  const contatos = new Map(r.contatos.map((c) => [c.id, c]));
  const nomes = new Map(r.responsaveis.map((p) => [p.id, p.nome ?? null]));
  const etapas = new Map(r.etapas.map((e) => [e.id, e]));
  const nome = (id?: string | null) => (id ? (nomes.get(id) ?? null) : null);

  const orgs = porId(r.empresas).map((e) => ({
    pipedriveId: nEmp(e.id),
    name: e.nome || "(sem nome)",
    ownerName: null as string | null,
    syncedAt,
  }));
  const persons = porId(r.contatos).map((c) => ({
    pipedriveId: nCon(c.id),
    name: c.nome || "(sem nome)",
    orgPipedriveId: c.empresa_id ? nEmp(c.empresa_id) : null,
    email: c.emails?.[0] ?? null,
    phone: c.telefones?.[0] ?? null,
    syncedAt,
  }));

  // próximo passo: a atividade aberta mais antiga (atrasada conta)
  const proxima = new Map<string, Retrato["atividades"][number]>();
  const ultima = new Map<string, string>();
  for (const a of r.atividades) {
    if (!a.negocio_id || !a.quando) continue;
    if (a.feita) {
      if (a.quando > (ultima.get(a.negocio_id) ?? "")) ultima.set(a.negocio_id, a.quando);
      continue;
    }
    const atual = proxima.get(a.negocio_id);
    if (!atual || a.quando < (atual.quando ?? "")) proxima.set(a.negocio_id, a);
  }

  const deals = porId(r.negocios).map((d) => {
    const e = d.etapa_id ? etapas.get(d.etapa_id) : undefined;
    const emp = d.empresa_id ? empresas.get(d.empresa_id) : undefined;
    const prox = proxima.get(d.id);
    const fee = d.fee_mensal ?? 0;
    return {
      pipedriveId: nNeg(d.id),
      title: d.titulo || emp?.nome || "(sem título)",
      orgId: d.empresa_id ? nEmp(d.empresa_id) : null,
      orgName: emp?.nome ?? null,
      personId: d.contato_id ? nCon(d.contato_id) : null,
      personName: (d.contato_id && contatos.get(d.contato_id)?.nome) || null,
      ownerId: d.responsavel_id ? nRes(d.responsavel_id) : null,
      ownerName: nome(d.responsavel_id),
      value: String(d.valor_total ?? 0),
      currency: "BRL",
      pipelineId: 1,
      pipelineName: "SOBE",
      stageId: d.etapa_id ? nEtp(d.etapa_id) : null,
      stageName: e?.nome ?? null,
      stageOrder: e?.posicao ?? null,
      status: STATUS[d.status] ?? "open",
      expectedCloseDate: d.fechamento_previsto?.slice(0, 10) ?? null,
      wonTime: data(d.ganho_em),
      isRecurring: fee > 0,
      monthlyValue: fee > 0 ? String(fee) : null,
      contractMonths: d.duracao_meses ? Math.round(d.duracao_meses) : null,
      lastActivityAt: relogioSP(ultima.get(d.id)),
      nextActivityAt: relogioSP(prox?.quando),
      nextActivitySubject: prox?.assunto ?? null,
      addTime: data(d.criado_em),
      updateTime: data(d.atualizado_em),
      raw: { crmId: d.id },
      syncedAt,
    };
  });

  const noFunil = new Set(r.negocios.map((d) => d.id));
  const activities = porId(r.atividades).map((a) => ({
    pipedriveId: nAtv(a.id),
    dealPipedriveId: a.negocio_id && noFunil.has(a.negocio_id) ? nNeg(a.negocio_id) : null,
    subject: a.assunto || "(sem assunto)",
    type: a.tipo ? (TIPO[a.tipo] ?? a.tipo) : null,
    ownerName: nome(a.responsavel_id),
    orgPipedriveId: a.empresa_id ? nEmp(a.empresa_id) : null,
    dueAt: data(a.quando),
    hasTime: true,
    done: a.feita,
    syncedAt,
  }));

  return { orgs, persons, deals, activities };
}
