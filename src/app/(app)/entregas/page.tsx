import Link from "next/link";
import { Button } from "@/components/ui/button";
import { artesPronto } from "@/lib/artes/servico";
import { Hero } from "@/components/ui/hero";
import { Progress } from "@/components/ui/progress";
import { Num } from "@/components/motion/num";
import { DeliverableFormDialog } from "@/components/deliverable-form";
import { DeliverablesKanban } from "@/components/deliverables-kanban";
import { EntregasFilters } from "@/components/filters";
import { AlertsPanel } from "@/components/alerts-panel";
import { buildAlerts, summarizeCompanyMonth } from "@/lib/alerts";
import { currentMonthRef, daysLeftInMonth, monthLabel } from "@/lib/format";
import {
  getActiveCompanies,
  getCategories,
  getCompanyBySlug,
  getDeliverables,
} from "@/lib/queries";
import { toDeliverableCard } from "@/lib/serialize";

export const dynamic = "force-dynamic";

export default async function EntregasPage({
  searchParams,
}: {
  searchParams: Promise<{ empresa?: string; mes?: string }>;
}) {
  const { empresa, mes } = await searchParams;
  const monthRef = mes ?? currentMonthRef();
  const artesOk = await artesPronto();

  const [companies, categories] = await Promise.all([
    getActiveCompanies(),
    getCategories(),
  ]);
  const deliverableCompanies = companies.filter((c) => c.hasDeliverables);

  const company = empresa ? await getCompanyBySlug(empresa) : null;
  const items = await getDeliverables(company?.id, monthRef);
  const cards = items.map(toDeliverableCard);

  const planned = cards.reduce((s, d) => s + d.plannedQty, 0);
  const delivered = cards.reduce(
    (s, d) => s + Math.min(d.deliveredQty, d.plannedQty),
    0
  );
  const pending = Math.max(planned - delivered, 0);
  const percent = planned > 0 ? Math.round((delivered / planned) * 100) : 0;

  const scope = company ? [company] : deliverableCompanies;
  const summaries = scope.map((c) =>
    summarizeCompanyMonth(
      c,
      monthRef,
      items.filter((d) => d.companyId === c.id)
    )
  );
  const alerts = buildAlerts(summaries, []);

  const companyOptions = deliverableCompanies.map((c) => ({
    id: c.id,
    name: c.name,
  }));
  const categoryOptions = categories.map((c) => ({ id: c.id, name: c.name }));

  const fechou = planned > 0 && pending === 0;
  const dias = daysLeftInMonth(monthRef);

  return (
    <div className="page">
      <Hero
        eyebrow={`${company ? company.name : "Todas as marcas"}, ${monthLabel(monthRef).toLowerCase().replace("/", " de ")}`}
        title={
          planned === 0 ? (
            "Nada planejado ainda"
          ) : (
            <>
              <Num value={delivered} /> de {planned} entregues
            </>
          )
        }
        detail={
          fechou
            ? "Mês fechado. Tudo entregue."
            : planned > 0 && dias > 0
              ? `Faltam ${pending} em ${dias} ${dias === 1 ? "dia" : "dias"}.`
              : undefined
        }
        actions={
          <>
            {artesOk && (
              <Button asChild variant="outline">
                <Link href="/entregas/aprovacoes">Aprovações dos clientes</Link>
              </Button>
            )}
            <EntregasFilters
              companies={deliverableCompanies}
              selectedCompany={empresa}
              selectedMonth={monthRef}
            />
            <DeliverableFormDialog
              companies={companyOptions}
              categories={categoryOptions}
              defaultMonth={monthRef}
              defaultCompanyId={company?.id}
            />
          </>
        }
      >
        {planned > 0 && (
          <Progress value={percent} color="var(--ct)" className="mt-6 h-5" label={`${percent}% entregue`} />
        )}
      </Hero>

      {alerts.some((a) => a.level !== "ok") && (
        <section className="painel">
          <AlertsPanel alerts={alerts.filter((a) => a.level !== "ok")} />
        </section>
      )}

      <DeliverablesKanban
        items={cards}
        companies={companyOptions}
        categories={categoryOptions}
        defaultMonth={monthRef}
        showCompany={!company}
      />
    </div>
  );
}
