import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { financeEntries, integrations, leads, pipelineDeals } from "@/lib/db/schema";
import { LEAD_INTERESTS } from "@/lib/leads";
import { Card, CardContent, CardHeader, CardTitle, Stat } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { AlertStack } from "@/components/alert-stack";
import { Num } from "@/components/motion/num";
import { SyncButton } from "@/components/sync-button";
import { TaskItem } from "@/components/task-item";
import { WonDeals } from "@/components/won-deals";
import { buildAlerts } from "@/lib/alerts";
import { getSession } from "@/lib/auth";
import { crmSource } from "@/lib/crm-source";
import {
  getActiveCompanies,
  getActiveGoals,
  getDueActivities,
  getMonthSummaries,
  getOverdueTasks,
  getRecentItems,
  getTodayTasks,
} from "@/lib/queries";
import { goalProgress } from "@/lib/goals";
import { curva } from "@/lib/curva";
import { addMonths, monthBalances, monthShort } from "@/lib/finance";
import { CrmActivityList } from "@/components/crm-activities";
import { monthlyOf, summarizeRevenue, wonDate } from "@/lib/revenue";
import {
  brl,
  currentMonthRef,
  greeting,
  monthLabel,
  todayISO,
} from "@/lib/format";
import { toTaskItem } from "@/lib/serialize";

export const dynamic = "force-dynamic";

const DIAS = [
  "domingo",
  "segunda-feira",
  "terça-feira",
  "quarta-feira",
  "quinta-feira",
  "sexta-feira",
  "sábado",
];
const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

function diaPorExtenso(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return `${DIAS[date.getUTCDay()]}, ${d} de ${MESES[m - 1]}`;
}

export default async function DashboardPage() {
  const monthRef = currentMonthRef();
  const today = todayISO();
  const session = await getSession();
  const admin = session?.role === "admin";
  const nome = (admin ? "Pedro" : session?.name?.split(" ")[0]) || "tudo bem";

  const [
    summaries,
    todayTasks,
    overdueTasks,
    companies,
    openDeals,
    [integration],
    wonDeals,
    goals,
    recentItems,
    crmActivities,
    newLeads,
    finance,
  ] = await Promise.all([
    getMonthSummaries(monthRef),
    getTodayTasks(),
    getOverdueTasks(),
    getActiveCompanies(),
    db.select().from(pipelineDeals).where(eq(pipelineDeals.status, "open")),
    db.select().from(integrations).where(eq(integrations.provider, crmSource().provider)),
    db.select().from(pipelineDeals).where(eq(pipelineDeals.status, "won")),
    getActiveGoals(),
    getRecentItems(),
    getDueActivities(),
    db
      .select()
      .from(leads)
      .where(eq(leads.seen, false))
      .orderBy(desc(leads.createdAt))
      .limit(8),
    // dinheiro e notas a emitir vêm do ERP: só o admin vê
    admin
      ? db
          .select({
            payer: financeEntries.payer,
            monthRef: financeEntries.monthRef,
            direction: financeEntries.direction,
            entity: financeEntries.entity,
            amount: financeEntries.amount,
            nfStatus: financeEntries.nfStatus,
          })
          .from(financeEntries)
      : Promise.resolve([]),
  ]);

  const nfPending = finance.filter((f) => f.nfStatus === "pendente" && f.monthRef <= monthRef);
  const saldos = monthBalances(
    finance.map((f) => ({ ...f, amount: Number(f.amount) })),
    Array.from({ length: 6 }, (_, i) => addMonths(monthRef, i))
  );

  const overdueActivities = openDeals.filter(
    (d) => d.nextActivityAt && d.nextActivityAt.toISOString().slice(0, 10) < today
  ).length;
  const noFollowUp = openDeals.filter((d) => !d.nextActivityAt).length;

  const companyById = new Map(companies.map((c) => [c.id, c]));
  const goalRows = goals
    .map((g) => ({ g, p: goalProgress(g, recentItems), c: companyById.get(g.companyId) }))
    .filter((r) => r.c);

  const alerts = [
    ...buildAlerts(summaries, overdueTasks, { overdueActivities, noFollowUp }),
    ...goalRows
      .filter((r) => r.p.behind)
      .map((r) => ({
        level: "warning" as const,
        companySlug: r.c!.slug,
        href: `/empresas/${r.c!.slug}`,
        message: `${r.c!.name}: ${r.g.title.toLowerCase()} em ${r.p.done} de ${r.g.targetQty} ${
          r.g.period === "week" ? "esta semana" : "este mês"
        }, faltam ${r.p.daysLeft} ${r.p.daysLeft === 1 ? "dia" : "dias"}.`,
      })),
    ...(newLeads.length > 0
      ? [
          {
            level: "warning" as const,
            href: "/leads",
            message: `${newLeads.length} ${
              newLeads.length === 1 ? "lead novo do site esperando" : "leads novos do site esperando"
            } retorno no funil Pedro Santos.`,
          },
        ]
      : []),
    ...(nfPending.length > 0
      ? [
          {
            level: "warning" as const,
            href: "/erp",
            message: `${nfPending.length} ${
              nfPending.length === 1 ? "nota fiscal a emitir" : "notas fiscais a emitir"
            }: ${[...new Set(nfPending.map((n) => n.payer))].join(", ")}.`,
          },
        ]
      : []),
  ].sort((a, b) => (a.level === b.level ? 0 : a.level === "critical" ? -1 : 1));
  const companyOptions = companies.map((c) => ({ id: c.id, name: c.name }));
  const pipelineTotal = openDeals.reduce((s, d) => s + parseFloat(d.value ?? "0"), 0);
  const revenue = summarizeRevenue(wonDeals);
  const active = summaries.filter((s) => s.totalPlanned > 0);

  const pendentes = alerts.filter((a) => a.level !== "ok");
  const planejadas = active.reduce((n, s) => n + s.totalPlanned, 0);
  const entregues = active.reduce((n, s) => n + s.totalDelivered, 0);
  const temDinheiro = saldos.some((b) => b.income > 0 || b.outPj > 0 || b.outPf > 0);
  const vmax = Math.max(...saldos.map((b) => b.left), 1);
  const vmin = Math.min(...saldos.map((b) => b.left), 0);
  const linha = curva(saldos.map((b, i) => [i * 60, 82 - ((b.left - vmin) / (vmax - vmin)) * 74]));

  return (
    <div className="page">
      <section data-hero className="hero">
        <div className="hj">
          <div>
            <p className="sob">
              {greeting()}, {nome}. Hoje é {diaPorExtenso(today)}.
            </p>
            <h1>
              {pendentes.length === 0
                ? "Nada atrasado. O dia está seu."
                : `${pendentes.length} ${pendentes.length === 1 ? "coisa precisa" : "coisas precisam"} de você`}
            </h1>
          </div>
          <AlertStack alerts={pendentes} />
        </div>
      </section>

      <div className={temDinheiro && active.length > 0 ? "g3" : "g2"}>
        <section className="painel">
          <div className="lin mb-3">
            <h2>Para fazer hoje</h2>
            <Link href="/tarefas" prefetch={false} className="text-[15px] font-semibold text-ink-muted hover:text-ink">
              Todas
            </Link>
          </div>
          {todayTasks.length === 0 ? (
            <p className="text-ink-muted">Nenhuma tarefa marcada para hoje.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {todayTasks.map((t) => (
                <TaskItem key={t.id} companies={companyOptions} task={toTaskItem(t)} />
              ))}
            </div>
          )}
        </section>

        {temDinheiro && (
          <Link href="/erp" prefetch={false} className="painel vai">
            <h2>{saldos[0].left < 0 ? "Falta neste mês" : "Sobra neste mês"}</h2>
            <p className={`num ${saldos[0].left < 0 ? "text-coral" : ""}`}>
              <Num value={Math.abs(saldos[0].left)} as="brl" />
            </p>
            <svg viewBox="0 0 300 90" className="mt-4 w-full overflow-visible" aria-hidden>
              <path className="traca" pathLength={1} d={linha} fill="none" stroke="var(--grana)" strokeWidth={6} strokeLinecap="round" />
            </svg>
            <span className="mt-2 flex justify-between text-[14px] font-semibold text-ink-muted">
              <span>{monthShort(saldos[0].monthRef)}</span>
              <span>{monthShort(saldos[5].monthRef)}</span>
            </span>
          </Link>
        )}

        {active.length > 0 && (
          <section className="painel">
            <h2>Entregas de {monthLabel(monthRef).split("/")[0].toLowerCase()}</h2>
            <p className="num">
              <Num value={entregues} /> de {planejadas}
            </p>
            <div className="mt-4 flex flex-col gap-3.5">
              {active.map((s) => (
                <Link
                  key={s.company.id}
                  href={`/empresas/${s.company.slug}`}
                  className="group block"
                >
                  <div className="mb-2 flex items-baseline justify-between gap-4">
                    <span className="flex items-center gap-2 text-[15px] font-medium group-hover:text-coral">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: s.company.color }}
                      />
                      {s.company.name}
                    </span>
                    <span className="text-[14px] text-ink-muted tabular-nums">
                      {s.totalDelivered} de {s.totalPlanned} entregues
                      <span className="ml-2 font-extrabold text-ink">
                        {s.percent}%
                      </span>
                    </span>
                  </div>
                  <Progress
                    value={s.percent}
                    color={s.company.color}
                    label={`${s.company.name}: ${s.percent}% entregue`}
                  />
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>

      {openDeals.length > 0 ? (
        <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          {pipelineTotal > 0 && <Stat label="Em negociação na SOBE" value={<Num value={pipelineTotal} as="brl" />} />}
          <Stat label="Negócios abertos na SOBE" value={openDeals.length} />
          <Stat
            label="Atividades atrasadas"
            value={overdueActivities}
            tone={overdueActivities > 0 ? "attention" : "default"}
          />
          <Stat label="Sem próximo passo" value={noFollowUp} tone={noFollowUp > 0 ? "attention" : "default"} />
        </div>
      ) : (
        <Card>
          <CardContent className="py-6">
            <p className="text-ink-muted">
              O funil da SOBE ainda não foi sincronizado.{" "}
              <Link href="/integracoes" prefetch={false} className="font-semibold text-ink underline underline-offset-4">
                Ver integrações
              </Link>
            </p>
          </CardContent>
        </Card>
      )}

      {newLeads.length > 0 && (
        <section className="painel">
          <h2>Leads novos do site</h2>
          <div className="grid gap-2 md:grid-cols-2">
            {newLeads.map((l) => (
              <Link key={l.id} href="/leads" prefetch={false} className="cartao">
                <span className="t">
                  {l.name}
                  {l.organization ? `, ${l.organization}` : ""}
                </span>
                <span className="d">{l.interest ? (LEAD_INTERESTS[l.interest] ?? l.interest) : "Contato"}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {goalRows.length > 0 && (
        <section className="painel">
          <h2>Metas da semana e do mês</h2>
          <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
              {goalRows.map(({ g, p, c }) => (
                <Link key={g.id} href={`/empresas/${c!.slug}`} className="group block">
                  <div className="mb-1.5 flex items-baseline justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2 text-[14.5px] group-hover:text-coral">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: c!.color }}
                      />
                      <span className="truncate">
                        <span className="font-medium">{c!.name}</span>{" "}
                        <span className="text-ink-muted">{g.title}</span>
                      </span>
                    </span>
                    <span
                      className={`shrink-0 font-display text-[15.5px] font-extrabold tabular-nums ${
                        p.behind ? "text-coral" : p.remaining === 0 ? "text-money" : "text-ink"
                      }`}
                    >
                      {p.done}/{g.targetQty}
                    </span>
                  </div>
                  <Progress
                    value={p.percent}
                    color={p.behind ? "var(--coral)" : p.remaining === 0 ? "var(--money)" : c!.color}
                    label={`${c!.name} ${g.title}: ${p.done} de ${g.targetQty}`}
                  />
                  <p className="mt-1 text-[13px] text-ink-faint">
                    {g.period === "week" ? "esta semana" : "este mês"}
                    {p.remaining > 0 &&
                      `, ${p.daysLeft} ${p.daysLeft === 1 ? "dia restante" : "dias restantes"}`}
                    {`; ${g.period === "week" ? "semana passada" : "mês passado"} ${p.previousDone} de ${g.targetQty}`}
                  </p>
                </Link>
              ))}
          </div>
        </section>
      )}

      {crmActivities.length > 0 && (
        <section className="painel">
          <div className="lin mb-3">
            <h2>Atividades comerciais</h2>
            <Link href="/clientes" prefetch={false} className="text-[15px] font-semibold text-ink-muted hover:text-ink">
              Ver clientes
            </Link>
          </div>
          <CrmActivityList activities={crmActivities} />
        </section>
      )}

      {wonDeals.length > 0 && (
        <div className="g2">
            <Card>
              <CardHeader>
                <CardTitle>Últimos negócios fechados</CardTitle>
              </CardHeader>
              <CardContent>
                <WonDeals
                  deals={revenue.recent.map((d) => ({
                    id: d.id,
                    title: d.title,
                    orgName: d.orgName,
                    value: parseFloat(d.value ?? "0"),
                    wonAt: wonDate(d),
                    isRecurring: d.isRecurring,
                    monthly: monthlyOf(d),
                  }))}
                />
              </CardContent>
            </Card>
          <div className="flex flex-col gap-3.5">
            <Stat
              label={`Fechado em ${monthLabel(monthRef).split("/")[0].toLowerCase()}`}
              value={<Num value={revenue.wonThisMonth} as="brl" />}
              note={`${brl(revenue.wonThisYear)} acumulado no ano`}
              tone={revenue.wonThisMonth > 0 ? "money" : "default"}
            />
            <Stat
              label="Receita recorrente por mês"
              value={revenue.mrr > 0 ? <Num value={revenue.mrr} as="brl" /> : "Não marcada"}
              note={
                revenue.mrr > 0
                  ? `${brl(revenue.mrr * 12)} por ano`
                  : "Marque os contratos mensais na lista de fechados"
              }
              tone={revenue.mrr > 0 ? "money" : "default"}
            />
          </div>
        </div>
      )}

      <div className="flex justify-end">
        <SyncButton
          lastSyncAt={integration?.lastSyncAt?.toISOString() ?? null}
          configured={crmSource().configured}
          auto
        />
      </div>
    </div>
  );
}
