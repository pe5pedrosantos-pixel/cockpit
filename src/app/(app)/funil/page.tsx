import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { integrations, pipelineDeals } from "@/lib/db/schema";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { DealFormDialog, type StageOption } from "@/components/deal-form";
import { FunilFilters } from "@/components/funil-filters";
import { FunnelSwitch } from "@/components/funnel-switch";
import { Board, Column } from "@/components/motion/board";
import { FlowFunnel } from "@/components/motion/flow-funnel";
import { Num } from "@/components/motion/num";
import { Hero } from "@/components/ui/hero";
import { SyncButton } from "@/components/sync-button";
import { DealDetail } from "@/components/deal-detail";
import { crmSource } from "@/lib/crm-source";
import { getPipedriveConfig } from "@/lib/pipedrive/client";
import { CRM_URL } from "@/lib/sobe/client";
import { brl, dateShort, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

function sameDay(a: Date, iso: string) {
  return a.toISOString().slice(0, 10) === iso;
}

export default async function FunilPage({
  searchParams,
}: {
  searchParams: Promise<{
    etapa?: string;
    responsavel?: string;
    empresa?: string;
    status?: string;
    valorMin?: string;
    ate?: string;
  }>;
}) {
  const filters = await searchParams;
  const fonte = crmSource();
  const configured = fonte.configured;
  const pdDomain = getPipedriveConfig()?.domain || null;

  const [allDeals, [integration]] = await Promise.all([
    db.select().from(pipelineDeals).orderBy(asc(pipelineDeals.stageOrder)),
    db.select().from(integrations).where(eq(integrations.provider, fonte.provider)),
  ]);

  const lastSyncAt = integration?.lastSyncAt ?? null;
  const syncError =
    integration?.status === "error"
      ? ((integration.meta as { lastError?: string } | null)?.lastError ?? null)
      : null;

  // etapas disponíveis para o formulário de novo negócio
  const stageOptions: StageOption[] = [
    ...new Map(
      allDeals
        .filter((d) => d.stageId)
        .map((d) => [
          d.stageId as number,
          {
            id: d.stageId as number,
            name: d.stageName ?? "Etapa",
            pipelineId: d.pipelineId,
            pipelineName: d.pipelineName,
            order: d.stageOrder ?? 999,
          },
        ])
    ).values(),
  ]
    .sort((a, b) => a.order - b.order)
    .map(({ id, name, pipelineId, pipelineName }) => ({
      id,
      name,
      pipelineId,
      pipelineName,
    }));

  // ── vazio: integração ainda não trouxe dados ────────────────────────────
  if (allDeals.length === 0) {
    return (
      <div className="page">
        <Hero
          eyebrow="Funil da SOBE"
          title="Nenhum negócio por aqui ainda"
          actions={
            <>
              <FunnelSwitch current="sobe" />
              {configured && <DealFormDialog stages={[]} />}
              <SyncButton lastSyncAt={lastSyncAt?.toISOString() ?? null} configured={configured} />
            </>
          }
        />
        <Card>
          <CardContent className="flex flex-col items-start gap-3 p-8">
            <Badge tone={configured ? "warning" : "primary"}>
              {configured ? "Sem dados" : "Não conectado"}
            </Badge>
            <h2 className="text-lg font-semibold">
              {configured
                ? "Nenhum negócio sincronizado ainda"
                : "Integração com o Pipedrive não configurada"}
            </h2>
            <p className="max-w-xl text-sm text-ink-muted">
              {configured
                ? "Clique em “Sincronizar agora” para trazer os negócios, as etapas e as atividades."
                : "Adicione PIPEDRIVE_API_TOKEN e PIPEDRIVE_COMPANY_DOMAIN nas variáveis de ambiente para ativar o funil."}
            </p>
            {syncError && (
              <p className="rounded-lg bg-attention-bg px-3 py-2 text-sm text-coral">
                {syncError}
              </p>
            )}
            <Link
              href="/integracoes"
              className="inline-flex items-center gap-1 text-sm font-medium text-coral hover:underline"
            >
              Ir para Integrações <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ── filtros ─────────────────────────────────────────────────────────────
  const statusFilter = filters.status ?? "open";
  const minValue = filters.valorMin ? parseFloat(filters.valorMin) : null;

  const deals = allDeals.filter((d) => {
    if (statusFilter !== "all" && (d.status ?? "open") !== statusFilter)
      return false;
    if (filters.etapa && d.stageName !== filters.etapa) return false;
    if (filters.responsavel && d.ownerName !== filters.responsavel) return false;
    if (filters.empresa && d.orgName !== filters.empresa) return false;
    if (minValue !== null && parseFloat(d.value ?? "0") < minValue) return false;
    if (filters.ate) {
      if (!d.expectedCloseDate || d.expectedCloseDate > filters.ate) return false;
    }
    return true;
  });

  const today = todayISO();
  const total = deals.reduce((s, d) => s + parseFloat(d.value ?? "0"), 0);
  const open = deals.filter((d) => (d.status ?? "open") === "open");
  const overdueActivities = deals.filter(
    (d) => d.nextActivityAt && d.nextActivityAt.toISOString().slice(0, 10) < today
  );
  const noNextActivity = open.filter((d) => !d.nextActivityAt);

  // colunas na ordem das etapas do Pipedrive
  const stageOrder = new Map<string, number>();
  for (const d of allDeals) {
    const name = d.stageName ?? "Sem etapa";
    const order = d.stageOrder ?? 999;
    if (!stageOrder.has(name) || order < stageOrder.get(name)!) {
      stageOrder.set(name, order);
    }
  }
  // o CRM da SOBE informa todas as etapas, inclusive as vazias
  const etapasCrm = (integration?.meta as { etapas?: { nome: string; posicao: number; tipo: string }[] } | null)?.etapas ?? [];
  const fechadas = new Set(etapasCrm.filter((e) => e.tipo !== "open").map((e) => e.nome));
  if (fonte.readOnly) for (const e of etapasCrm) stageOrder.set(e.nome, e.posicao);
  const stages = [...stageOrder.entries()]
    .sort((a, b) => a[1] - b[1])
    .filter(([name]) => statusFilter !== "open" || !fechadas.has(name))
    .map(([name]) => name);

  const owners = [
    ...new Set(allDeals.map((d) => d.ownerName).filter(Boolean)),
  ].sort() as string[];
  const companies = [
    ...new Set(allDeals.map((d) => d.orgName).filter(Boolean)),
  ].sort() as string[];

  const visibleStages = filters.etapa ? [filters.etapa] : stages;

  const etapas = stages.map((stage) => {
    const list = open.filter((d) => (d.stageName ?? "Sem etapa") === stage);
    return { label: stage, count: list.length, value: list.reduce((n, d) => n + parseFloat(d.value ?? "0"), 0) };
  });
  const quantos = `${deals.length} ${deals.length === 1 ? "negócio" : "negócios"}${statusFilter === "open" ? (deals.length === 1 ? " aberto" : " abertos") : ""}`;
  const resumo = [
    overdueActivities.length > 0 &&
      `${overdueActivities.length} com atividade atrasada`,
    noNextActivity.length > 0 && `${noNextActivity.length} sem próximo passo`,
  ].filter(Boolean);

  return (
    <div className="page">
      <Hero
        eyebrow={total > 0 ? quantos : "Funil da SOBE"}
        title={total > 0 ? <Num value={total} as="brl" /> : quantos}
        detail={resumo.length > 0 ? resumo.join(", ") : undefined}
        actions={
          <>
            <FunnelSwitch current="sobe" />
            <DealFormDialog stages={stageOptions} />
            <SyncButton
              lastSyncAt={lastSyncAt?.toISOString() ?? null}
              configured={configured}
              auto
            />
          </>
        }
      >
        {open.length > 0 && <FlowFunnel stages={etapas} />}
      </Hero>

      {syncError && (
        <p className="rounded-lg bg-attention-bg px-3 py-2 text-sm text-coral">
          Última sincronização falhou: {syncError}
        </p>
      )}

      <FunilFilters
        stages={stages}
        owners={owners}
        companies={companies}
        current={filters}
      />
      {lastSyncAt && (
        <p className="px-1 text-[14.5px] text-ink-muted">
          Dados do {fonte.name}, de{" "}
          {lastSyncAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}.
          Clique num negócio para ver os detalhes.
        </p>
      )}

      {deals.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-ink-muted">
            Nenhum negócio corresponde a esses filtros.
          </CardContent>
        </Card>
      ) : (
        <Board n={visibleStages.length} minCol={158}>
          {visibleStages.map((stage) => {
            const stageDeals = deals.filter(
              (d) => (d.stageName ?? "Sem etapa") === stage
            );
            const stageTotal = stageDeals.reduce(
              (s, d) => s + parseFloat(d.value ?? "0"),
              0
            );
            return (
              <Column
                key={stage}
                id={stage}
                title={stage}
                count={stageDeals.length}
                note={stageTotal > 0 ? brl(stageTotal) : undefined}
              >
                {stageDeals.map((d) => {
                  const nextISO = d.nextActivityAt
                    ?.toISOString()
                    .slice(0, 10);
                  const overdue = nextISO && nextISO < today;
                  const dueToday = d.nextActivityAt
                    ? sameDay(d.nextActivityAt, today)
                    : false;
                  const value = parseFloat(d.value ?? "0");
                  return (
                    <DealDetail
                      key={d.id}
                      deal={{
                        id: d.id,
                        pipedriveId: d.pipedriveId,
                        title: d.title,
                        orgName: d.orgName,
                        personName: d.personName,
                        stageName: d.stageName,
                        ownerName: d.ownerName,
                        crmUrl: fonte.readOnly
                          ? `${CRM_URL}/negocios/${(d.raw as { crmId?: string } | null)?.crmId ?? ""}`
                          : pdDomain && d.pipedriveId
                            ? `https://${pdDomain}.pipedrive.com/deal/${d.pipedriveId}`
                            : null,
                      }}
                      className="cartao"
                    >
                      {d.status === "won" && <Badge tone="success" className="mb-1.5">Ganho</Badge>}
                      {d.status === "lost" && <Badge className="mb-1.5">Perdido</Badge>}
                      <span className="t">{d.title}</span>
                      <span className="d">
                        {d.orgName && d.orgName !== d.title && <span>{d.orgName}</span>}
                        {d.ownerName && <span>{d.ownerName}</span>}
                      </span>
                      {value > 0 && (
                        <strong className="mt-1.5 block text-[17px] tracking-[-0.02em]">{brl(value)}</strong>
                      )}
                      {d.expectedCloseDate && (
                        <span className="d">Previsão {dateShort(d.expectedCloseDate)}</span>
                      )}
                      {d.nextActivityAt && (
                        <span className={cn("d", (overdue || dueToday) && "font-bold text-coral")}>
                          {overdue ? "Atrasado: " : dueToday ? "Hoje: " : ""}
                          {d.nextActivitySubject ?? "Próxima atividade"}, {dateShort(d.nextActivityAt.toISOString())}
                        </span>
                      )}
                    </DealDetail>
                  );
                })}

                {stageDeals.length === 0 && (
                  <p className="px-1.5 py-4 text-[14.5px] text-ink-muted">Vazio</p>
                )}
              </Column>
            );
          })}
        </Board>
      )}
    </div>
  );
}
