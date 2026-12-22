import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { Hero } from "@/components/ui/hero";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertsPanel } from "@/components/alerts-panel";
import { DeliverableFormDialog } from "@/components/deliverable-form";
import { DeliverablesKanban } from "@/components/deliverables-kanban";
import { EntregasFilters } from "@/components/filters";
import { GoalsPanel } from "@/components/goals-panel";
import { LinkImportDialog } from "@/components/link-import";
import { PublicationFormDialog } from "@/components/publication-form";
import { PublishedList } from "@/components/published-list";
import { TaskFormDialog } from "@/components/task-form";
import { TaskItem } from "@/components/task-item";
import { buildAlerts, summarizeCompanyMonth } from "@/lib/alerts";
import { db } from "@/lib/db";
import { deliverables, tasks } from "@/lib/db/schema";
import { currentMonthRef, monthLabel, num } from "@/lib/format";
import { goalProgress } from "@/lib/goals";
import {
  getActiveCompanies,
  getActiveGoals,
  getCategories,
  getCompanyBySlug,
  getCompanyHistory,
  getCompanyItems,
  getDeliverables,
} from "@/lib/queries";
import { toDeliverableCard, toTaskItem } from "@/lib/serialize";

export const dynamic = "force-dynamic";

export default async function CompanyPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ mes?: string }>;
}) {
  const { slug } = await params;
  const { mes } = await searchParams;
  const monthRef = mes ?? currentMonthRef();

  const company = await getCompanyBySlug(slug);
  if (!company) notFound();

  const [companies, categories, items, history, companyTasks, goals, published, allDeliverables] =
    await Promise.all([
      getActiveCompanies(),
      getCategories(),
      getDeliverables(company.id, monthRef),
      getCompanyHistory(company),
      db.query.tasks.findMany({
        where: eq(tasks.companyId, company.id),
        with: { company: true },
        orderBy: [asc(tasks.dueDate)],
      }),
      getActiveGoals(company.id),
      getCompanyItems(company.id),
      db
        .select({ id: deliverables.id, title: deliverables.title, monthRef: deliverables.monthRef })
        .from(deliverables)
        .where(eq(deliverables.companyId, company.id)),
    ]);

  const cards = items.map(toDeliverableCard);
  const summary = summarizeCompanyMonth(company, monthRef, items);
  const alerts = buildAlerts([summary], []);

  const goalRows = goals.map((g) => {
    const p = goalProgress(g, published);
    return {
      id: g.id,
      title: g.title,
      platform: g.platform,
      format: g.format,
      targetQty: g.targetQty,
      period: g.period as "week" | "month",
      done: p.done,
      remaining: p.remaining,
      percent: p.percent,
      daysLeft: p.daysLeft,
      behind: p.behind,
      periodStart: p.period.start,
      periodEnd: p.period.end,
      previousDone: p.previousDone,
    };
  });

  const companyOptions = companies
    .filter((c) => c.hasDeliverables)
    .map((c) => ({ id: c.id, name: c.name }));
  const categoryOptions = categories.map((c) => ({ id: c.id, name: c.name }));

  const byCategory = new Map<string, { planned: number; delivered: number }>();
  for (const d of cards) {
    const key = d.categoryName ?? d.title;
    const cur = byCategory.get(key) ?? { planned: 0, delivered: 0 };
    cur.planned += d.plannedQty;
    cur.delivered += Math.min(d.deliveredQty, d.plannedQty);
    byCategory.set(key, cur);
  }

  const hasPlan = summary.totalPlanned > 0;

  return (
    <div className="page">
      <Hero
        eyebrow={
          <span className="flex items-center gap-2.5">
            <span className="h-3.5 w-3.5 rounded-full ring-2 ring-[#15161A]" style={{ backgroundColor: company.color }} />
            {company.description || `Entregas de ${monthLabel(monthRef).toLowerCase().replace("/", " de ")}`}
          </span>
        }
        title={company.name}
        detail={
          hasPlan ? (
            <>
              {summary.totalDelivered} de {summary.totalPlanned} entregues em{" "}
              {monthLabel(monthRef).split("/")[0].toLowerCase()}
              {summary.remaining === 0
                ? ". Tudo concluído."
                : summary.paceNeeded !== null
                  ? `. Faltam ${summary.remaining} em ${summary.daysLeft} dias, cerca de ${num(summary.paceNeeded)} por dia.`
                  : "."}
            </>
          ) : undefined
        }
        actions={
          <>
            <EntregasFilters companies={[]} selectedMonth={monthRef} showCompany={false} />
            <PublicationFormDialog
              companyId={company.id}
              companyName={company.name}
              defaultMonth={monthRef}
            />
            <LinkImportDialog
              companyId={company.id}
              companyName={company.name}
              defaultMonth={monthRef}
              deliverables={allDeliverables}
              goalsOnly={goals.length > 0 && allDeliverables.length === 0}
            />
          </>
        }
      >
        {hasPlan && (
          <Progress value={summary.percent} color="var(--ct)" className="mt-6 h-5" label={`${summary.percent}% entregue`} />
        )}
      </Hero>

      {(goalRows.length > 0 || !hasPlan) && (
        <section className="painel"><GoalsPanel goals={goalRows} companyId={company.id} color={company.color} /></section>
      )}

      {byCategory.size > 1 && (
        <section className="painel">
          <h2>Por tipo de entrega</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[...byCategory.entries()].map(([name, v]) => {
                  const p = v.planned > 0 ? Math.round((v.delivered / v.planned) * 100) : 0;
                  return (
                    <div key={name} className="rounded-[15px] bg-soft p-3.5">
                      <div className="mb-1.5 flex items-center justify-between gap-2 text-[13.5px]">
                        <span className="truncate font-medium">{name}</span>
                        <span className="shrink-0 tabular-nums text-ink-muted">
                          {v.delivered} de {v.planned}
                        </span>
                      </div>
                      <Progress value={p} color={company.color} />
                    </div>
                  );
                })}
              </div>
        </section>
      )}

      <Tabs defaultValue={hasPlan ? "entregas" : "publicado"}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <TabsList>
            <TabsTrigger value="entregas">Entregas</TabsTrigger>
            <TabsTrigger value="publicado">
              Publicado{published.length > 0 ? ` (${published.length})` : ""}
            </TabsTrigger>
            <TabsTrigger value="tarefas">Tarefas</TabsTrigger>
            <TabsTrigger value="historico">Histórico</TabsTrigger>
          </TabsList>
          <div className="flex gap-2">
            <TaskFormDialog companies={companyOptions} defaultCompanyId={company.id} />
            <DeliverableFormDialog
              companies={companyOptions}
              categories={categoryOptions}
              defaultMonth={monthRef}
              defaultCompanyId={company.id}
            />
          </div>
        </div>

        <TabsContent value="entregas" className="flex flex-col gap-4">
          {hasPlan && (
            <AlertsPanel
              alerts={alerts.filter((a) => a.level !== "ok")}
              emptyMessage={`${company.name} está em dia neste mês.`}
            />
          )}
          <DeliverablesKanban
            items={cards}
            companies={companyOptions}
            categories={categoryOptions}
            defaultMonth={monthRef}
            showCompany={false}
          />
        </TabsContent>

        <TabsContent value="publicado">
          <PublishedList
            items={published.map((p) => ({
              id: p.id,
              url: p.url,
              platform: p.platform,
              format: p.format,
              title: p.title,
              monthRef: p.monthRef,
              publishedAt: p.publishedAt,
              deliverableTitle: p.deliverable?.title ?? null,
            }))}
          />
        </TabsContent>

        <TabsContent value="tarefas" className="flex flex-col gap-2">
          {companyTasks.length === 0 && (
            <p className="text-[15px] text-ink-muted">Nenhuma tarefa para {company.name}.</p>
          )}
          {companyTasks.map((t) => (
            <TaskItem key={t.id} task={toTaskItem(t)} companies={companyOptions} />
          ))}
        </TabsContent>

        <TabsContent value="historico" className="flex flex-col gap-2">
          {history.length === 0 && (
            <p className="text-[15px] text-ink-muted">Ainda não há histórico de entregas.</p>
          )}
          {history.map((h) => (
            <div
              key={h.monthRef}
              className="flex items-center gap-4 rounded-[15px] bg-paper px-4 py-3"
            >
              <div className="w-32 shrink-0">
                <p className="text-[15px] font-medium">{monthLabel(h.monthRef)}</p>
                <p className="text-[13px] tabular-nums text-ink-muted">
                  {h.totalDelivered} de {h.totalPlanned}
                  {h.extra > 0 && (
                    <span className="text-money">, +{h.extra} extra</span>
                  )}
                </p>
              </div>
              <Progress value={h.percent} color={company.color} className="flex-1" />
              <span className="w-12 text-right font-display text-[15.5px] font-extrabold tabular-nums">
                {h.percent}%
              </span>
            </div>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  );
}
