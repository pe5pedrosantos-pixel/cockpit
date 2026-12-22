"use client";

import { useOptimistic, useRef, useState, useTransition } from "react";
import { createTask, setTaskStatus } from "@/lib/actions/tasks";
import { Board, Column } from "@/components/motion/board";
import { Check } from "@/components/motion/check";
import { Seg } from "@/components/motion/seg";
import { TaskFormDialog } from "@/components/task-form";
import type { TaskItemData } from "@/components/task-item";
import { PRIORITY_LABEL } from "@/components/status-maps";
import { Button } from "@/components/ui/button";
import { dateShort, todayISO } from "@/lib/format";
import { festa } from "@/lib/motion";
import { cn } from "@/lib/utils";

type ColKey = "A_FAZER" | "EM_ANDAMENTO" | "CONCLUIDA";

const COLUMNS: { key: ColKey; label: string; empty: string }[] = [
  { key: "A_FAZER", label: "A fazer", empty: "Nada na fila." },
  { key: "EM_ANDAMENTO", label: "Em andamento", empty: "Arraste para cá o que começou." },
  { key: "CONCLUIDA", label: "Concluídas", empty: "Nada concluído ainda." },
];
const VISTA_CONCLUIDAS = 12;

const FILTROS = {
  todas: { label: "Todas", ok: () => true },
  hoje: { label: "Hoje", ok: (d: string | null | undefined, h: string) => d === h },
  atrasadas: { label: "Atrasadas", ok: (d: string | null | undefined, h: string) => !!d && d < h },
  proximas: { label: "Próximas", ok: (d: string | null | undefined, h: string) => !d || d > h },
} as const;
type Filtro = keyof typeof FILTROS;

/** Campo de tarefa rápida, dentro do bloco principal. */
export function QuickTask() {
  const ref = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  return (
    <form
      ref={ref}
      className="form"
      action={(fd) => {
        if (!String(fd.get("title") ?? "").trim()) return;
        fd.set("priority", "MEDIA");
        fd.set("status", "A_FAZER");
        start(async () => {
          await createTask(fd);
          ref.current?.reset();
          ref.current?.querySelector("input")?.focus();
        });
      }}
    >
      <input className="ent flex-1" name="title" placeholder="Nova tarefa" aria-label="Nova tarefa" maxLength={200} required autoComplete="off" />
      <Button type="submit" disabled={pending} className="h-[52px] px-6">
        {pending ? "Adicionando…" : "Adicionar"}
      </Button>
    </form>
  );
}

export function TasksKanban({
  tasks,
  companies,
}: {
  tasks: TaskItemData[];
  companies: { id: number; name: string }[];
}) {
  const [, startTransition] = useTransition();
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [tudo, setTudo] = useState(false);
  const quadro = useRef<HTMLDivElement>(null);
  const [list, moveLocal] = useOptimistic(tasks, (cur, m: { id: number; status: ColKey }) =>
    cur.map((t) => (t.id === m.id ? { ...t, status: m.status } : t))
  );
  const today = todayISO();
  const abertas = list.filter((t) => t.status !== "CONCLUIDA");

  const move = (id: number, status: ColKey) => {
    if (status === "CONCLUIDA" && abertas.length === 1 && abertas[0].id === id) festa(quadro.current);
    startTransition(async () => {
      moveLocal({ id, status });
      await setTaskStatus(id, status);
    });
  };

  return (
    <div ref={quadro} className="flex flex-col gap-3">
      <Seg label="Prazo" className="self-start">
        {(Object.keys(FILTROS) as Filtro[]).map((k) => {
          const n = abertas.filter((t) => FILTROS[k].ok(t.dueDate, today)).length;
          return (
            <button key={k} type="button" aria-pressed={filtro === k} onClick={() => setFiltro(k)}>
              {FILTROS[k].label}
              {k !== "todas" && n > 0 && <span className={cn("conta", k === "atrasadas" && "bg-coral text-on-coral")}>{n}</span>}
            </button>
          );
        })}
      </Seg>
      <Board n={3} minCol={250} onMove={(id, col) => move(id, col as ColKey)}>
        {COLUMNS.map((col) => {
          const feitas = col.key === "CONCLUIDA";
          const da = list.filter(
            (t) => ((t.status as ColKey) ?? "A_FAZER") === col.key && (feitas || FILTROS[filtro].ok(t.dueDate, today))
          );
          // as concluídas mais novas primeiro
          const ordem = feitas ? [...da].sort((a, b) => b.id - a.id) : da;
          const vis = feitas && !tudo ? ordem.slice(0, VISTA_CONCLUIDAS) : ordem;
          return (
            <Column key={col.key} id={col.key} title={col.label} count={da.length}>
              {vis.map((t) => (
                <TaskCard key={t.id} t={t} today={today} companies={companies} onMove={move} />
              ))}
              {da.length === 0 && <p className="px-1.5 py-4 text-[14.5px] text-ink-muted">{col.empty}</p>}
              {ordem.length > vis.length && (
                <button type="button" onClick={() => setTudo(true)} className="cursor-pointer rounded-xl py-2.5 text-[14.5px] font-semibold text-ink-muted hover:text-ink">
                  Mostrar mais {ordem.length - vis.length}
                </button>
              )}
            </Column>
          );
        })}
      </Board>
    </div>
  );
}

function TaskCard({
  t,
  today,
  companies,
  onMove,
}: {
  t: TaskItemData;
  today: string;
  companies: { id: number; name: string }[];
  onMove: (id: number, s: ColKey) => void;
}) {
  const feita = t.status === "CONCLUIDA";
  const atrasada = !feita && !!t.dueDate && t.dueDate < today;
  const alta = !feita && (t.priority === "URGENTE" || t.priority === "ALTA");
  return (
    <div className="cartao flex items-start gap-3" data-id={t.id} data-arrasta>
      <Check
        on={feita}
        className="-mt-0.5"
        aria-label={`${feita ? "Reabrir" : "Concluir"} ${t.title}`}
        onClick={() => onMove(t.id, feita ? "A_FAZER" : "CONCLUIDA")}
      />
      <TaskFormDialog
        companies={companies}
        initial={t}
        trigger={
          <button type="button" className="min-w-0 flex-1 cursor-pointer text-left">
            <span className="t">{t.title}</span>
            <span className="d">
              <span className="inline-flex items-center gap-1.5">
                {t.companyColor && <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: t.companyColor }} />}
                {t.companyName ?? "Pessoal"}
              </span>
              <span className={cn((atrasada || alta) && "font-bold text-coral")}>
                {t.dueDate ? `${atrasada ? "Atrasada, " : ""}${dateShort(t.dueDate)}` : ""}
                {t.dueDate && alta ? " · " : ""}
                {alta || !t.dueDate ? (PRIORITY_LABEL[t.priority] ?? t.priority) : ""}
              </span>
            </span>
          </button>
        }
      />
    </div>
  );
}
