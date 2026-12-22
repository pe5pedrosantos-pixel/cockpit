"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CalendarPlus, Mail, NotebookPen, Phone } from "lucide-react";
import type { ClientRow } from "@/lib/queries";
import { activityWhen } from "@/lib/activities";
import { ActivityFormDialog, NoteFormDialog } from "@/components/crm-activities";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Select } from "@/components/ui/input";
import { ClientBubbles } from "@/components/client-bubbles";
import { Seg } from "@/components/motion/seg";
import { brl, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";

const STATUS_LABEL: Record<ClientRow["status"], string> = {
  cliente: "Cliente",
  negociacao: "Em negociação",
  perdido: "Só perdidos",
  "sem-negocio": "Sem negócio",
};

function normalize(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

const FILTERS: { key: string; label: string }[] = [
  { key: "ativos", label: "Em jogo" },
  { key: "negociacao", label: "Negociando" },
  { key: "cliente", label: "Clientes" },
  { key: "todos", label: "Todas" },
];
const MAX_BUBBLES = 30;

const BRAND_LABEL: Record<ClientRow["brand"], string> = { sobe: "SOBE", pedro: "Pedro Santos" };
const BRANDS: { key: "todas" | ClientRow["brand"]; label: string }[] = [
  { key: "todas", label: "Todas" },
  { key: "pedro", label: "Pedro Santos" },
  { key: "sobe", label: "SOBE" },
];

/** Clientes em círculos (o tamanho é o que está em jogo) e em lista. */
export function ClientList({ clients: all, eyebrow, actions, children }: {
  clients: ClientRow[];
  eyebrow: string;
  actions: React.ReactNode;
  children?: React.ReactNode;
}) {
  const [brand, setBrand] = useState<(typeof BRANDS)[number]["key"]>("todas");
  const clients = useMemo(() => (brand === "todas" ? all : all.filter((c) => c.brand === brand)), [all, brand]);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<string>("ativos");
  const [limit, setLimit] = useState(40);
  const [openId, setOpenId] = useState<number | null>(null);
  const today = todayISO();
  const open = clients.find((c) => c.pipedriveId === openId) ?? null;
  const ultimo = useRef<ClientRow | null>(null);
  if (open) ultimo.current = open;

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const x of clients) c[x.status] = (c[x.status] ?? 0) + 1;
    return c;
  }, [clients]);
  const countOf = (k: string) =>
    k === "ativos" ? (counts.cliente ?? 0) + (counts.negociacao ?? 0) : k === "todos" ? clients.length : (counts[k] ?? 0);

  const visible = useMemo(() => {
    const term = normalize(q.trim());
    return clients.filter((c) => {
      if (status === "ativos" && c.status !== "cliente" && c.status !== "negociacao") return false;
      if (status !== "ativos" && status !== "todos" && c.status !== status) return false;
      if (!term) return true;
      return (
        normalize(c.name).includes(term) ||
        c.contacts.some(
          (p) =>
            normalize(p.name).includes(term) ||
            (p.email && normalize(p.email).includes(term))
        ) ||
        c.openDeals.some((d) => normalize(d.title).includes(term))
      );
    });
  }, [clients, q, status]);

  const bubbles = useMemo(() => {
    const valor = (c: ClientRow) => c.wonValue + c.openDeals.reduce((s, d) => s + Number(d.value ?? 0), 0);
    const temValor = clients.some((c) => valor(c) > 0);
    const ordem = clients
      .map((c) => ({
        id: c.pipedriveId,
        brand: c.brand,
        name: c.name,
        status: c.status,
        weight: temValor ? valor(c) : c.wonDeals * 2 + c.openDeals.length,
      }))
      .sort((a, b) => b.weight - a.weight || (a.status === "cliente" ? -1 : 0))
      .filter((b) => b.status === "cliente" || b.status === "negociacao");
    // o funil Pedro Santos é menor: entra inteiro, e a SOBE completa o espaço
    const pedro = ordem.filter((b) => b.brand === "pedro").slice(0, MAX_BUBBLES);
    const sobe = ordem.filter((b) => b.brand === "sobe").slice(0, MAX_BUBBLES - pedro.length);
    return [...pedro, ...sobe].sort((a, b) => b.weight - a.weight);
  }, [clients]);
  const visibleIds = useMemo(() => new Set(visible.map((c) => c.pipedriveId)), [visible]);

  return (
    <>
      <section data-hero className="hero">
        <div className="cg">
          <div>
            <p className="sob">{eyebrow}</p>
            <h1>Quem está perto de você</h1>
            <input
              className="ent mb-3 mt-5"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar empresa, contato ou negócio"
              aria-label="Buscar clientes"
            />
            <div className="mb-2.5">
              <Seg label="Marca">
                {BRANDS.map((b) => (
                  <button key={b.key} type="button" aria-pressed={brand === b.key} onClick={() => setBrand(b.key)}>
                    {b.label}
                  </button>
                ))}
              </Seg>
            </div>
            <Seg label="Situação">
              {FILTERS.map((f) => (
                <button key={f.key} type="button" aria-pressed={status === f.key} onClick={() => setStatus(f.key)}>
                  {f.label}
                </button>
              ))}
            </Seg>
            <p className="legenda mt-4">
              <span><i style={{ background: "#15161A" }} />Negociando</span>
              <span><i style={{ background: "#fff" }} />Cliente</span>
            </p>
            <div className="acoes mt-5">{actions}</div>
          </div>
          <ClientBubbles bubbles={bubbles} visible={visibleIds} onOpen={setOpenId} />
        </div>
      </section>

      {/* as pendências do CRM são só da SOBE */}
      {brand !== "pedro" && children}

      <div className="lin px-1">
        <h2 className="titulo">
          {visible.length} {visible.length === 1 ? "empresa" : "empresas"}
        </h2>
        <Select className="w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Situação das empresas">
          <option value="ativos">Clientes e em negociação ({countOf("ativos")})</option>
          <option value="cliente">Clientes ({countOf("cliente")})</option>
          <option value="negociacao">Em negociação ({countOf("negociacao")})</option>
          <option value="perdido">Só perdidos ({countOf("perdido")})</option>
          <option value="sem-negocio">Sem negócio ({countOf("sem-negocio")})</option>
          <option value="todos">Todas ({clients.length})</option>
        </Select>
      </div>

      {visible.length === 0 ? (
        <p className="painel text-ink-muted">
          {clients.length === 0 ? "Nenhuma empresa sincronizada ainda." : "Nenhuma empresa encontrada."}
        </p>
      ) : (
        <div className="overflow-hidden rounded-xl bg-paper">
          {visible.slice(0, limit).map((c, i) => {
            const target = { orgPipedriveId: c.pipedriveId, label: c.name };
            const needsNext = c.status === "negociacao" && !c.nextActivity;
            return (
              <div
                key={c.pipedriveId}
                className={cn(
                  "group grid gap-3 px-4 py-3.5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto] md:items-start",
                  i > 0 && "border-t border-border"
                )}
              >
                <div className="min-w-0">
                  <button type="button" onClick={() => setOpenId(c.pipedriveId)} className="block max-w-full cursor-pointer truncate text-left text-[16.5px] font-bold tracking-[-0.01em] hover:underline">{c.name}</button>
                  <p className="text-[13px] text-ink-muted">
                    <span className="font-semibold text-ink">{BRAND_LABEL[c.brand]}</span>, {STATUS_LABEL[c.status].toLowerCase()}
                    {c.wonDeals > 0 && c.status === "cliente"
                      ? `, ${c.wonDeals} ${c.wonDeals === 1 ? "negócio ganho" : "negócios ganhos"}`
                      : ""}
                    {c.ownerName ? `, com ${c.ownerName}` : ""}
                  </p>
                  {c.openDeals.length > 0 && (
                    <ul className="mt-1.5 flex flex-col gap-0.5">
                      {c.openDeals.slice(0, 3).map((d) => (
                        <li key={d.id} className="truncate text-[13.5px]">
                          {d.title}
                          {d.stageName && (
                            <span className="text-ink-muted"> em {d.stageName}</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="flex min-w-0 flex-col gap-1">
                  {c.contacts.length === 0 && (
                    <span className="text-[13.5px] text-ink-faint">Sem contato cadastrado</span>
                  )}
                  {c.contacts.slice(0, 3).map((p, j) => (
                    <div key={j} className="min-w-0 text-[13.5px]">
                      <p className="truncate font-medium">{p.name}</p>
                      <div className="flex flex-wrap gap-x-3 text-ink-muted">
                        {p.email && (
                          <a
                            href={`mailto:${p.email}`}
                            className="inline-flex min-w-0 items-center gap-1 hover:text-coral"
                          >
                            <Mail className="h-3 w-3 shrink-0" />
                            <span className="truncate">{p.email}</span>
                          </a>
                        )}
                        {p.phone && (
                          <a
                            href={`https://wa.me/${p.phone.replace(/\D/g, "").replace(/^(?!55)(\d{10,11})$/, "55$1")}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 hover:text-coral"
                          >
                            <Phone className="h-3 w-3 shrink-0" />
                            {p.phone}
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                  {c.contacts.length > 3 && (
                    <span className="text-[13px] text-ink-faint">
                      e mais {c.contacts.length - 3}
                    </span>
                  )}
                </div>

                <div className="min-w-0 text-[13.5px]">
                  {c.nextActivity ? (
                    <>
                      <p className="truncate">{c.nextActivity.subject}</p>
                      <p
                        className={cn(
                          "text-ink-muted",
                          c.nextActivity.overdue && "font-semibold text-coral"
                        )}
                      >
                        {activityWhen(c.nextActivity.day, c.nextActivity.time, today)}
                      </p>
                    </>
                  ) : (
                    <p className={cn(needsNext ? "text-ink" : "text-ink-faint")}>
                      {needsNext ? "Sem próximo passo" : "Nada agendado"}
                    </p>
                  )}
                </div>

                {c.brand === "pedro" ? (
                  <Link href="/leads" className="text-[14px] font-semibold text-ink-muted hover:text-ink hover:underline">
                    Abrir no funil
                  </Link>
                ) : (
                <div className="flex gap-1">
                  <ActivityFormDialog
                    target={target}
                    trigger={
                      <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Nova atividade para ${c.name}`}>
                        <CalendarPlus className="h-4 w-4" />
                      </Button>
                    }
                  />
                  <NoteFormDialog
                    target={target}
                    trigger={
                      <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Registrar nota para ${c.name}`}>
                        <NotebookPen className="h-4 w-4" />
                      </Button>
                    }
                  />
                </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {visible.length > limit && (
        <Button variant="outline" className="self-center" onClick={() => setLimit(limit + 80)}>
          Mostrar mais {Math.min(80, visible.length - limit)}
        </Button>
      )}

      {ultimo.current && <ClientSheet client={open ?? ultimo.current} open={!!open} onClose={() => setOpenId(null)} today={today} />}
    </>
  );
}

function ClientSheet({ client: c, open, onClose, today }: { client: ClientRow; open: boolean; onClose: () => void; today: string }) {
  const target = { orgPipedriveId: c.pipedriveId, label: c.name };
  const valor = c.wonValue + c.openDeals.reduce((s, d) => s + Number(d.value ?? 0), 0);
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent title={c.name} description={`${BRAND_LABEL[c.brand]}, ${STATUS_LABEL[c.status].toLowerCase()}${c.ownerName ? `, com ${c.ownerName}` : ""}`} side className="max-w-[32rem]">
        {valor > 0 && <p className="num mb-5">{brl(valor)}</p>}
        <div className="mb-6 flex flex-wrap gap-2">
          {c.brand === "pedro" ? (
            <Button asChild variant="outline">
              <Link href="/leads">Abrir no funil Pedro Santos</Link>
            </Button>
          ) : (
            <>
              <ActivityFormDialog target={target} />
              <NoteFormDialog target={target} />
            </>
          )}
        </div>
        <section className="mb-6">
          <h3 className="mb-2 font-bold">Próximo passo</h3>
          {c.nextActivity ? (
            <p>
              {c.nextActivity.subject}{" "}
              <span className={cn("text-ink-muted", c.nextActivity.overdue && "font-bold text-coral")}>
                {activityWhen(c.nextActivity.day, c.nextActivity.time, today)}
              </span>
            </p>
          ) : (
            <p className="text-ink-muted">Nada agendado.</p>
          )}
        </section>
        <section className="mb-6">
          <h3 className="mb-2 font-bold">Negócios abertos</h3>
          {c.openDeals.length === 0 && <p className="text-ink-muted">Nenhum.</p>}
          <ul className="flex flex-col gap-2">
            {c.openDeals.map((d) => (
              <li key={d.id} className="rounded-[14px] bg-soft px-4 py-3">
                <span className="block font-semibold">{d.title}</span>
                <span className="text-[14.5px] text-ink-muted">
                  {[d.stageName, Number(d.value ?? 0) > 0 ? brl(d.value) : null].filter(Boolean).join(", ")}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h3 className="mb-2 font-bold">Contatos</h3>
          {c.contacts.length === 0 && <p className="text-ink-muted">Sem contato cadastrado.</p>}
          <ul className="flex flex-col gap-2">
            {c.contacts.map((p, i) => (
              <li key={i} className="rounded-[14px] bg-soft px-4 py-3">
                <span className="block font-semibold">{p.name}</span>
                {p.email && (
                  <a href={`mailto:${p.email}`} className="block text-[14.5px] text-ink-muted hover:underline [overflow-wrap:anywhere]">
                    {p.email}
                  </a>
                )}
                {p.phone && <span className="block text-[14.5px] text-ink-muted">{p.phone}</span>}
              </li>
            ))}
          </ul>
        </section>
      </DialogContent>
    </Dialog>
  );
}
