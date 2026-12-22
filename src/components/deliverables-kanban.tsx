"use client";

import { useEffect, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import { Link2, Minus, Plus, Trash2 } from "lucide-react";
import {
  deleteDeliverable,
  incrementDelivered,
  setDeliverableStatus,
} from "@/lib/actions/deliverables";
import { addItem } from "@/lib/actions/items";
import { Board, Column } from "@/components/motion/board";
import { Num } from "@/components/motion/num";
import { Seg } from "@/components/motion/seg";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input, Label, Select } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  DeliverableFormDialog,
  type DeliverableFormData,
} from "@/components/deliverable-form";
import { dateShort, monthLabel, pct, todayISO } from "@/lib/format";
import { FORMATS } from "@/lib/platforms";
import { festa } from "@/lib/motion";
import { cn } from "@/lib/utils";

export interface DeliverableCardData extends DeliverableFormData {
  id: number;
  companyId: number;
  title: string;
  monthRef: string;
  plannedQty: number;
  deliveredQty: number;
  status: string;
  effectiveStatus: string;
  companyName: string;
  companyColor: string;
  categoryName?: string | null;
  /** quantas entregas têm link registrado */
  linkCount?: number;
}

/** Registra uma entrega nova já com o link — soma 1 e guarda a prova. */
function AddLinkButton({
  deliverableId,
  companyId,
  monthRef,
}: {
  deliverableId: number;
  companyId: number;
  monthRef: string;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function submit(fd: FormData) {
    setError(null);
    fd.set("deliverableId", String(deliverableId));
    fd.set("companyId", String(companyId));
    fd.set("monthRef", monthRef);
    startTransition(async () => {
      const r = await addItem(fd);
      if (r.ok) setOpen(false);
      else setError(r.message);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="subtle"
          size="icon"
          className="h-9 w-9"
          aria-label="Registrar entrega com link"
          title="Registrar entrega com link"
        >
          <Link2 className="h-3 w-3" />
        </Button>
      </DialogTrigger>
      <DialogContent title="Registrar entrega">
        <form action={submit} className="flex flex-col gap-4">
          <p className="-mt-2 text-[14.5px] text-ink-muted">
            Conta como uma entrega a mais e guarda o link como prova.
          </p>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`al-url-${deliverableId}`}>Link da publicação</Label>
            <Input
              id={`al-url-${deliverableId}`}
              name="url"
              required
              autoFocus
              placeholder="https://www.instagram.com/p/…"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`al-fmt-${deliverableId}`}>Formato</Label>
              <Select id={`al-fmt-${deliverableId}`} name="format" defaultValue="">
                <option value="">Identificar pelo link</option>
                {Object.entries(FORMATS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`al-date-${deliverableId}`}>Publicado em</Label>
              <Input
                id={`al-date-${deliverableId}`}
                name="publishedAt"
                type="date"
                defaultValue={todayISO()}
              />
            </div>
          </div>
          {error && (
            <p className="rounded-md bg-attention-bg px-3 py-2 text-[14.5px] text-coral">
              {error}
            </p>
          )}
          <Button type="submit" disabled={isPending}>
            {isPending ? "Registrando…" : "Registrar entrega"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type ColKey = "PLANEJADO" | "EM_ANDAMENTO" | "CONCLUIDO";

const COLUMNS: { key: ColKey; label: string }[] = [
  { key: "PLANEJADO", label: "A fazer" },
  { key: "EM_ANDAMENTO", label: "Em produção" },
  { key: "CONCLUIDO", label: "Entregues" },
];

function columnOf(item: DeliverableCardData): ColKey {
  if (item.status === "CONCLUIDO") return "CONCLUIDO";
  if (item.status === "PLANEJADO") return "PLANEJADO";
  return "EM_ANDAMENTO"; // EM_ANDAMENTO e ATRASADO
}

type Change = { id: number; delta?: number; col?: ColKey };

/** Mesma regra do servidor, para a tela responder na hora. */
function apply(list: DeliverableCardData[], c: Change) {
  return list.map((d) => {
    if (d.id !== c.id) return d;
    if (c.col) return { ...d, status: c.col, deliveredQty: c.col === "CONCLUIDO" ? d.plannedQty : d.deliveredQty };
    const deliveredQty = Math.min(Math.max(d.deliveredQty + (c.delta ?? 0), 0), d.plannedQty);
    const status =
      deliveredQty >= d.plannedQty
        ? "CONCLUIDO"
        : d.status === "CONCLUIDO" || (d.status === "PLANEJADO" && deliveredQty > 0)
          ? "EM_ANDAMENTO"
          : d.status;
    return { ...d, deliveredQty, status };
  });
}

interface Options {
  companies: { id: number; name: string }[];
  categories: { id: number; name: string }[];
  defaultMonth: string;
  showCompany?: boolean;
}

/** Entregas do mês: em casas para marcar, por marca, ou num quadro por etapa. */
export function DeliverablesKanban({ items, ...opt }: { items: DeliverableCardData[] } & Options) {
  const [, startTransition] = useTransition();
  const [view, setView] = useState<"casas" | "etapas">("casas");
  const [list, change] = useOptimistic(items, apply);

  const onDelta = (id: number, delta: number) =>
    startTransition(async () => {
      change({ id, delta });
      await incrementDelivered(id, delta);
    });
  const move = (id: number, col: ColKey) =>
    startTransition(async () => {
      change({ id, col });
      await setDeliverableStatus(id, col);
    });

  if (items.length === 0) {
    return (
      <div className="painel text-ink-muted">
        Nenhuma entrega planejada em {monthLabel(opt.defaultMonth).toLowerCase()}. Use “Nova entrega” para começar.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <Seg label="Ver entregas" className="self-start">
        <button type="button" aria-pressed={view === "casas"} onClick={() => setView("casas")}>
          Marcar entregas
        </button>
        <button type="button" aria-pressed={view === "etapas"} onClick={() => setView("etapas")}>
          Por etapa
        </button>
      </Seg>
      {view === "casas" ? (
        <Casas list={list} onDelta={onDelta} {...opt} />
      ) : (
        <Board n={3} minCol={270} onMove={(id, col) => move(id, col as ColKey)}>
          {COLUMNS.map((col) => {
            const da = list.filter((d) => columnOf(d) === col.key);
            const qty = da.reduce(
              (s, d) => s + (col.key === "CONCLUIDO" ? d.deliveredQty : Math.max(d.plannedQty - d.deliveredQty, 0)),
              0
            );
            return (
              <Column
                key={col.key}
                id={col.key}
                title={col.label}
                count={da.length}
                note={da.length > 0 ? `${qty} ${qty === 1 ? "peça" : "peças"}` : undefined}
              >
                {da.map((item) => (
                  <DeliverableCard key={item.id} item={item} onDelta={onDelta} {...opt} />
                ))}
                {da.length === 0 && <p className="px-1.5 py-4 text-[14.5px] text-ink-muted">Nenhuma entrega aqui.</p>}
              </Column>
            );
          })}
        </Board>
      )}
    </div>
  );
}

const MAX_CASAS = 40;

function Casas({
  list,
  onDelta,
  companies,
  categories,
  defaultMonth,
  showCompany,
}: { list: DeliverableCardData[]; onDelta: (id: number, d: number) => void } & Options) {
  const groups = useMemo(() => {
    const g = new Map<number, DeliverableCardData[]>();
    for (const d of list) g.set(d.companyId, [...(g.get(d.companyId) ?? []), d]);
    return [...g.values()];
  }, [list]);
  return (
    <div className={cn("grid items-start gap-3.5", groups.length > 1 && "md:grid-cols-2", groups.length > 2 && "xl:grid-cols-3")}>
      {groups.map((g) => (
        <CompanyPanel key={g[0].companyId} g={g} showCompany={showCompany !== false}>
          {g.map((d) => (
            <div key={d.id}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="min-w-0 text-[15px]">
                  <span className="font-semibold">{d.title}</span>
                  <span className={cn("text-ink-muted", d.effectiveStatus === "ATRASADO" && "font-semibold text-coral")}>
                    {" "}
                    {d.deliveredQty} de {d.plannedQty}
                    {d.deadline && `, até ${dateShort(d.deadline)}`}
                  </span>
                </p>
                <div className="flex shrink-0">
                  <AddLinkButton deliverableId={d.id} companyId={d.companyId} monthRef={d.monthRef} />
                  <DeliverableFormDialog companies={companies} categories={categories} initial={d} defaultMonth={defaultMonth} trigger="icon" />
                </div>
              </div>
              {d.plannedQty <= MAX_CASAS ? (
                <div className="slots">
                  {Array.from({ length: d.plannedQty }, (_, k) => {
                    const on = k < d.deliveredQty;
                    return (
                      <button
                        key={k}
                        type="button"
                        className="slot"
                        aria-pressed={on}
                        aria-label={`${d.title}: ${on ? "desmarcar" : "marcar"} uma entrega`}
                        onClick={() => onDelta(d.id, on ? -1 : 1)}
                      >
                        {k + 1}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Progress value={pct(d.deliveredQty, d.plannedQty)} className="flex-1" />
                  <Button variant="subtle" size="icon" aria-label="-1 entregue" disabled={d.deliveredQty <= 0} onClick={() => onDelta(d.id, -1)}>
                    <Minus className="h-4 w-4" />
                  </Button>
                  <Button variant="subtle" size="icon" aria-label="+1 entregue" disabled={d.deliveredQty >= d.plannedQty} onClick={() => onDelta(d.id, 1)}>
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
          ))}
        </CompanyPanel>
      ))}
    </div>
  );
}

/** Painel da marca; comemora quando ela chega a 100%. */
function CompanyPanel({ g, showCompany, children }: { g: DeliverableCardData[]; showCompany: boolean; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const planned = g.reduce((s, d) => s + d.plannedQty, 0);
  const percent = pct(g.reduce((s, d) => s + Math.min(d.deliveredQty, d.plannedQty), 0), planned);
  const antes = useRef(percent);
  useEffect(() => {
    if (percent >= 100 && antes.current < 100) festa(ref.current);
    antes.current = percent;
  }, [percent]);
  return (
    <section ref={ref} className="painel">
      {showCompany && (
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="titulo flex min-w-0 items-center gap-2.5">
            <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ backgroundColor: g[0].companyColor }} />
            <span className="truncate">{g[0].companyName}</span>
          </h2>
          <span className="text-[26px] font-extrabold tracking-[-0.04em]">
            <Num value={percent} as="pct" />
          </span>
        </div>
      )}
      <div className="flex flex-col gap-5">{children}</div>
    </section>
  );
}

function DeliverableCard({
  item,
  onDelta,
  companies,
  categories,
  defaultMonth,
  showCompany = true,
}: { item: DeliverableCardData; onDelta: (id: number, d: number) => void } & Options) {
  const [, startTransition] = useTransition();
  const percent = pct(item.deliveredQty, item.plannedQty);
  const late = item.effectiveStatus === "ATRASADO" && item.status !== "CONCLUIDO";
  return (
                <div className="cartao group" data-id={item.id} data-arrasta>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="t">{item.title}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12.5px] text-ink-muted">
                        {showCompany && (
                          <span className="inline-flex items-center gap-1">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: item.companyColor }}
                            />
                            {item.companyName}
                          </span>
                        )}
                        <span>{monthLabel(item.monthRef)}</span>
                        {item.deadline && (
                          <span className={cn(late && "font-medium text-coral")}>
                            até {dateShort(item.deadline)}
                          </span>
                        )}
                        {item.categoryName && <span>· {item.categoryName}</span>}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
                      <DeliverableFormDialog
                        companies={companies}
                        categories={categories}
                        initial={item}
                        defaultMonth={defaultMonth}
                        trigger="icon"
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Excluir"
                        onClick={() => {
                          if (confirm(`Excluir "${item.title}"?`))
                            startTransition(() => deleteDeliverable(item.id));
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center gap-2">
                    <Progress value={percent} className="flex-1" />
                    <span className="text-[12.5px] font-semibold tabular-nums">
                      {percent}%
                    </span>
                  </div>

                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-xs text-ink-muted tabular-nums">
                      <strong className="text-ink">
                        {item.deliveredQty}
                      </strong>
                      /{item.plannedQty} entregues
                      {item.plannedQty - item.deliveredQty > 0 && (
                        <>, faltam {item.plannedQty - item.deliveredQty}</>
                      )}
                      {(item.linkCount ?? 0) > 0 && (
                        <span className="block text-[12.5px] text-ink-faint">
                          {item.linkCount === item.deliveredQty
                            ? "todas com link"
                            : `${item.linkCount} com link`}
                        </span>
                      )}
                    </span>
                    <div className="flex items-center gap-1">
                      {late && <Badge tone="danger">Atrasado</Badge>}
                      <AddLinkButton
                        deliverableId={item.id}
                        companyId={item.companyId}
                        monthRef={item.monthRef}
                      />
                      <Button
                        variant="subtle"
                        size="icon"
                        className="h-8 w-8"
                        disabled={item.deliveredQty <= 0}
                        onClick={() =>
                          onDelta(item.id, -1)
                        }
                        aria-label="-1 entregue"
                      >
                        <Minus className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="subtle"
                        size="icon"
                        className="h-8 w-8"
                        disabled={item.deliveredQty >= item.plannedQty}
                        onClick={() =>
                          onDelta(item.id, 1)
                        }
                        aria-label="+1 entregue"
                      >
                        <Plus className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                </div>
  );
}
