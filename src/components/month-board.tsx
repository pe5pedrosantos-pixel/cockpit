"use client";

import { useEffect, useLayoutEffect, useOptimistic, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { setDeliverableDeadline } from "@/lib/actions/deliverables";
import { setTaskDue } from "@/lib/actions/tasks";
import { TaskFormDialog } from "@/components/task-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { arrasta, calmo, pousa } from "@/lib/motion";

export interface CalendarEvent {
  id: number;
  label: string;
  color: string;
  kind: "tarefa" | "entrega";
  done: boolean;
}
type Events = Record<string, CalendarEvent[]>;

const DIAS = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];
const NO_DIA = 3;
const chave = (e: CalendarEvent) => `${e.kind}-${e.id}`;

/** Mês com itens que mudam de dia ao arrastar; o dia abre com tudo. */
export function MonthBoard({
  monthRef,
  cells,
  events,
  today,
  companies,
}: {
  monthRef: string;
  cells: (number | null)[];
  events: Events;
  today: string;
  companies: { id: number; name: string }[];
}) {
  const [, startTransition] = useTransition();
  const [open, setOpen] = useState<string | null>(null);
  const raiz = useRef<HTMLDivElement>(null);
  const antes = useRef(monthRef);
  const chegada = useRef<{ ev: string; de: DOMRect } | null>(null);
  const [list, moveLocal] = useOptimistic(events, (cur: Events, m: { ev: string; from: string; to: string }) => {
    const e = cur[m.from]?.find((x) => chave(x) === m.ev);
    if (!e) return cur;
    return {
      ...cur,
      [m.from]: cur[m.from].filter((x) => x !== e),
      [m.to]: [e, ...(cur[m.to] ?? [])],
    };
  });

  const move = useRef<(ev: string, from: string, to: string) => void>(() => {});
  useEffect(() => {
    move.current = (ev, from, to) =>
      startTransition(async () => {
        moveLocal({ ev, from, to });
        const [kind, id] = ev.split("-");
        await (kind === "tarefa" ? setTaskDue(Number(id), to) : setDeliverableDeadline(Number(id), to));
      });
  });

  useEffect(() => {
    if (!raiz.current) return;
    return arrasta(raiz.current, "[data-ev]", "[data-dia]", (c, a, de) => {
      const from = c.closest<HTMLElement>("[data-dia]")?.dataset.dia;
      const to = a.dataset.dia!;
      if (!from || from === to) return;
      chegada.current = { ev: c.dataset.ev!, de };
      move.current(c.dataset.ev!, from, to);
    });
  }, []);

  useLayoutEffect(() => {
    const c = chegada.current;
    if (c) {
      chegada.current = null;
      pousa(raiz.current?.querySelector(`[data-ev="${c.ev}"]`), c.de);
    }
    if (antes.current !== monthRef) {
      const d = monthRef > antes.current ? 1 : -1;
      antes.current = monthRef;
      if (calmo()) return;
      raiz.current?.querySelectorAll(".dia").forEach((x, i) =>
        x.animate([{ opacity: 0, translate: `${d * 90}px 0` }, { opacity: 1, translate: "0 0" }], {
          duration: 460,
          delay: (d > 0 ? i % 7 : 6 - (i % 7)) * 28,
          easing: "cubic-bezier(.2,.9,.25,1)",
          fill: "backwards",
        })
      );
    }
  });

  const aberto = open ? (list[open] ?? []) : [];
  const [, mm, dd] = (open ?? "2026-01-01").split("-");

  return (
    <>
      <p className="px-1 text-[14.5px] text-ink-muted max-[820px]:hidden">
        Arraste um item para outro dia. Clique no dia para ver tudo.
      </p>
      <div className="cal" ref={raiz}>
        {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((d) => (
          <b key={d}>{d}</b>
        ))}
        {cells.map((day, i) => {
          if (day === null) return <div key={`v${i}`} className="dia fora" />;
          const iso = `${monthRef}-${String(day).padStart(2, "0")}`;
          const da = list[iso] ?? [];
          return (
            <div key={iso} className="dia" data-dia={iso} data-origem data-hoje={iso === today ? "1" : undefined} onClick={() => setOpen(iso)}>
              <button type="button" className="nd" aria-label={`Dia ${day}, ${da.length} ${da.length === 1 ? "item" : "itens"}`}>
                {day}
              </button>
              {da.slice(0, NO_DIA).map((e) => (
                <span
                  key={chave(e)}
                  className="ev"
                  data-ev={chave(e)}
                  data-arrasta
                  data-feito={e.done ? "1" : undefined}
                  title={e.label}
                  style={{ "--k": e.color } as React.CSSProperties}
                >
                  {e.label}
                </span>
              ))}
              {da.length > NO_DIA && (
                <span className="px-1 text-[13px] font-semibold text-ink-muted max-[820px]:text-[11.5px]">
                  +{da.length - NO_DIA}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <Dialog open={!!open} onOpenChange={(v) => !v && setOpen(null)}>
        <DialogContent title={`${Number(dd)}/${mm}`} description={open ? DIAS[new Date(`${open}T12:00:00`).getDay()] : ""} side className="max-w-[28rem]">
          <div className="flex flex-col gap-2">
            {aberto.length === 0 && <p className="text-ink-muted">Nada marcado.</p>}
            {aberto.map((e) => (
              <Link
                key={chave(e)}
                href={e.kind === "tarefa" ? "/tarefas" : "/entregas"}
                prefetch={false}
                onClick={() => setOpen(null)}
                className="ev !whitespace-normal !rounded-[14px] !p-3.5 !pl-5 !text-[16px]"
                data-feito={e.done ? "1" : undefined}
                style={{ "--k": e.color } as React.CSSProperties}
              >
                {e.label}
                <span className="block text-[14px] font-medium text-ink-muted">{e.kind === "tarefa" ? "Tarefa" : "Entrega"}</span>
              </Link>
            ))}
            {open && (
              <TaskFormDialog
                key={open}
                companies={companies}
                defaultDue={open}
                trigger={
                  <Button className="mt-3 self-start">
                    <Plus className="h-4 w-4" /> Tarefa neste dia
                  </Button>
                }
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
