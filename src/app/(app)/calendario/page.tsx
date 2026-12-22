import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { and, eq, isNotNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { deliverables, tasks } from "@/lib/db/schema";
import { Button } from "@/components/ui/button";
import { Hero } from "@/components/ui/hero";
import { MonthBoard, type CalendarEvent } from "@/components/month-board";
import { getActiveCompanies } from "@/lib/queries";
import { currentMonthRef, daysInMonth, monthLabel, todayISO } from "@/lib/format";

export const dynamic = "force-dynamic";

function shiftMonth(monthRef: string, delta: number) {
  const [y, m] = monthRef.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default async function CalendarioPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>;
}) {
  const { mes } = await searchParams;
  const monthRef = mes && /^\d{4}-\d{2}$/.test(mes) ? mes : currentMonthRef();
  const [year, month] = monthRef.split("-").map(Number);
  const today = todayISO();

  const [monthTasks, monthDeliverables, companies] = await Promise.all([
    db.query.tasks.findMany({
      where: isNotNull(tasks.dueDate),
      with: { company: true },
    }),
    db.query.deliverables.findMany({
      where: and(isNotNull(deliverables.deadline), eq(deliverables.monthRef, monthRef)),
      with: { company: true },
    }),
    getActiveCompanies(),
  ]);

  const events = new Map<string, CalendarEvent[]>();
  const push = (date: string, e: CalendarEvent) => {
    if (!date.startsWith(monthRef)) return;
    const list = events.get(date) ?? [];
    list.push(e);
    events.set(date, list);
  };
  for (const t of monthTasks) {
    if (t.dueDate)
      push(t.dueDate, {
        id: t.id,
        label: t.title,
        color: t.company?.color ?? "#8E8F98",
        kind: "tarefa",
        done: t.status === "CONCLUIDA",
      });
  }
  for (const d of monthDeliverables) {
    if (d.deadline)
      push(d.deadline, {
        id: d.id,
        label: `${d.title} (${d.deliveredQty}/${d.plannedQty})`,
        color: d.company.color,
        kind: "entrega",
        done: d.status === "CONCLUIDO",
      });
  }

  // dentro do dia: horários marcados em ordem ("12h", "13h30"), depois o
  // que não tem hora, e "fim do dia" por último
  const timeKey = (label: string) => {
    const m = label.match(/^\s*(\d{1,2})h(\d{2})?/i);
    if (m) return Number(m[1]) * 60 + Number(m[2] ?? 0);
    if (/^\s*fim do dia/i.test(label)) return 24 * 60 + 1;
    return 24 * 60;
  };
  for (const list of events.values()) {
    list.sort((a, b) => timeKey(a.label) - timeKey(b.label));
  }

  const firstWeekday = new Date(year, month - 1, 1).getDay();
  const totalDays = daysInMonth(monthRef);
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: totalDays }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const total = [...events.values()].reduce((n, l) => n + l.length, 0);
  const marcas = new Map<string, string>();
  for (const t of monthTasks)
    if (t.dueDate?.startsWith(monthRef)) marcas.set(t.company?.name ?? "Pessoal", t.company?.color ?? "#8E8F98");
  for (const d of monthDeliverables) marcas.set(d.company.name, d.company.color);

  return (
    <div className="page">
      <Hero
        eyebrow={total ? `${total} ${total === 1 ? "item" : "itens"} no mês` : "Mês livre"}
        title={monthLabel(monthRef).replace("/", " ")}
        actions={
          <>
            {monthRef !== currentMonthRef() && (
              <Button asChild variant="outline" className="h-[52px]">
                <Link href="/calendario" prefetch={false}>
                  Mês atual
                </Link>
              </Button>
            )}
            <div className="setas">
              <Link href={`/calendario?mes=${shiftMonth(monthRef, -1)}`} aria-label="Mês anterior" scroll={false}>
                <ChevronLeft className="h-6 w-6" />
              </Link>
              <Link href={`/calendario?mes=${shiftMonth(monthRef, 1)}`} aria-label="Próximo mês" scroll={false}>
                <ChevronRight className="h-6 w-6" />
              </Link>
            </div>
          </>
        }
      >
        {marcas.size > 0 && (
          <p className="legenda mt-5">
            {[...marcas].map(([nome, cor]) => (
              <span key={nome}>
                <i style={{ background: cor, boxShadow: "0 0 0 2px #15161A" }} />
                {nome}
              </span>
            ))}
          </p>
        )}
      </Hero>
      <MonthBoard
        monthRef={monthRef}
        cells={cells}
        events={Object.fromEntries(events)}
        today={today}
        companies={companies.map((c) => ({ id: c.id, name: c.name }))}
      />
    </div>
  );
}
