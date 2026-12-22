"use client";

import { useEffect, useId, useOptimistic, useRef, useState, useTransition } from "react";
import {
  ArrowRight,
  Check,
  Copy,
  Globe,
  Mail,
  MessageCircle,
  Plus,
  Trash2,
} from "lucide-react";
import {
  addLeadNote,
  createLead,
  deleteLead,
  getLeadNotes,
  markLeadSeen,
  moveLead,
  updateLead,
} from "@/lib/actions/leads";
import {
  LEAD_INTERESTS,
  LEAD_SOURCES,
  LEAD_STAGES,
  OPEN_STAGES,
  stageLabel,
  whatsappLink,
} from "@/lib/leads";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Board, Column } from "@/components/motion/board";
import { festa } from "@/lib/motion";
import { brl, dateLabel, dateShort, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface LeadCardData {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  organization: string | null;
  role: string | null;
  interest: string | null;
  message: string | null;
  stage: string;
  value: string | null;
  eventDate: string | null;
  nextStep: string | null;
  nextStepDate: string | null;
  lostReason: string | null;
  source: string;
  utmSource: string | null;
  utmCampaign: string | null;
  pageUrl: string | null;
  seen: boolean;
  createdAt: string;
}

// ─── Quadro ───────────────────────────────────────────────────────────────

export function LeadsBoard({ leads }: { leads: LeadCardData[] }) {
  const [, startTransition] = useTransition();
  const [openId, setOpenId] = useState<number | null>(null);
  const [perder, setPerder] = useState(false);
  const [list, moveLocal] = useOptimistic(leads, (cur, m: { id: number; stage: string }) =>
    cur.map((l) => (l.id === m.id ? { ...l, stage: m.stage, seen: true } : l))
  );
  // guarda o último aberto para a ficha poder se despedir com movimento
  const ultimo = useRef<LeadCardData | null>(null);
  const open = leads.find((l) => l.id === openId) ?? null;
  if (open) ultimo.current = open;

  const move = (id: number, stage: string) => {
    if (stage === "perdido") {
      // perder pede um motivo: abre a ficha já nessa pergunta
      setPerder(true);
      setOpenId(id);
      return;
    }
    startTransition(async () => {
      moveLocal({ id, stage });
      await moveLead(id, stage);
    });
    if (stage === "fechado") {
      setTimeout(() => festa(document.querySelector(`[data-id="${id}"]`)), 250);
    }
  };

  return (
    <>
      <p className="px-1 text-[14.5px] text-ink-muted max-[820px]:hidden">
        Arraste um lead entre as etapas ou clique para abrir a ficha.
      </p>
      <Board n={LEAD_STAGES.length} minCol={148} onMove={move}>
        {LEAD_STAGES.map((stage) => {
          const da = list.filter((l) => l.stage === stage.key);
          const total = da.reduce((s, l) => s + Number(l.value ?? 0), 0);
          return (
            <Column key={stage.key} id={stage.key} title={stage.label} count={da.length} note={total > 0 ? brl(total) : undefined}>
              {da.map((l) => (
                <LeadCard
                  key={l.id}
                  lead={l}
                  onOpen={() => {
                    setPerder(false);
                    setOpenId(l.id);
                  }}
                />
              ))}
              {da.length === 0 && <p className="px-1.5 py-4 text-[14.5px] text-ink-muted">Vazio</p>}
            </Column>
          );
        })}
      </Board>
      {ultimo.current && (
        <LeadDialog
          key={`${ultimo.current.id}-${perder}`}
          lead={open ?? ultimo.current}
          open={!!open}
          perguntarPerda={perder}
          onClose={() => setOpenId(null)}
        />
      )}
    </>
  );
}

function LeadCard({ lead: l, onOpen }: { lead: LeadCardData; onOpen: () => void }) {
  const today = todayISO();
  const overdue = l.nextStepDate && l.nextStepDate < today && OPEN_STAGES.includes(l.stage as never);
  const value = Number(l.value ?? 0);
  return (
    <button type="button" onClick={onOpen} className="cartao" data-id={l.id} data-arrasta>
      {!l.seen && (
        <span className="mb-1.5 inline-block rounded-lg bg-coral px-2 py-0.5 text-[13px] font-bold text-on-coral">Novo</span>
      )}
      <span className="t">{l.name}</span>
      <span className="d">
        {l.organization && <span>{l.organization}</span>}
        <span>{l.interest ? (LEAD_INTERESTS[l.interest] ?? l.interest) : (LEAD_SOURCES[l.source] ?? l.source)}</span>
      </span>
      {value > 0 && <strong className="mt-1.5 block text-[17px] tracking-[-0.02em]">{brl(value)}</strong>}
      {l.eventDate && <span className="d">Evento em {dateShort(l.eventDate)}</span>}
      {l.nextStep && (
        <span className={cn("d", overdue && "font-bold text-coral")}>
          {overdue ? "Atrasado: " : ""}
          {l.nextStep}
          {l.nextStepDate ? `, ${dateShort(l.nextStepDate)}` : ""}
        </span>
      )}
    </button>
  );
}

// ─── Detalhe do lead ──────────────────────────────────────────────────────

function LeadDialog({
  lead,
  open,
  perguntarPerda,
  onClose,
}: {
  lead: LeadCardData;
  open: boolean;
  perguntarPerda: boolean;
  onClose: () => void;
}) {
  const [notes, setNotes] = useState<{ id: number; content: string; createdAt: Date }[] | null>(null);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [lostReason, setLostReason] = useState("");
  const [askLost, setAskLost] = useState(perguntarPerda);
  const [isPending, startTransition] = useTransition();

  const loadNotes = () => getLeadNotes(lead.id).then(setNotes).catch(() => setNotes([]));

  useEffect(() => {
    if (!open) return;
    loadNotes();
    if (!lead.seen) markLeadSeen(lead.id).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lead.id, open]);

  const move = (stage: string, reason?: string) =>
    startTransition(async () => {
      const r = await moveLead(lead.id, stage, reason);
      if (r.message) setMsg({ ok: r.ok, text: r.message });
      setAskLost(false);
      loadNotes();
    });

  const wa = whatsappLink(lead.phone);
  const idx = LEAD_STAGES.findIndex((s) => s.key === lead.stage);
  const next = OPEN_STAGES.includes(lead.stage as never) ? LEAD_STAGES[idx + 1] : null;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent title={lead.name} side>
        <p className="-mt-3 mb-4 text-[14px] text-ink-muted">
          {[lead.organization, lead.role, stageLabel(lead.stage)].filter(Boolean).join(", ")}
          {lead.source === "site" && `. Veio do site em ${dateLabel(lead.createdAt)}`}
        </p>

        <div className="mb-4 flex flex-wrap gap-2">
          {wa && (
            <a href={wa} target="_blank" rel="noreferrer">
              <Button size="sm" variant="outline" type="button">
                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
              </Button>
            </a>
          )}
          {lead.email && (
            <a href={`mailto:${lead.email}`}>
              <Button size="sm" variant="outline" type="button">
                <Mail className="h-3.5 w-3.5" /> E-mail
              </Button>
            </a>
          )}
          {next && (
            <Button size="sm" type="button" disabled={isPending} onClick={() => move(next.key)}>
              <ArrowRight className="h-3.5 w-3.5" /> {next.label}
            </Button>
          )}
        </div>

        {/* etapas */}
        <div className="mb-5 flex flex-wrap gap-1.5">
          {LEAD_STAGES.map((s) => (
            <button
              key={s.key}
              type="button"
              disabled={isPending}
              onClick={() => (s.key === "perdido" ? setAskLost(true) : move(s.key))}
              className={cn(
                "min-h-10 cursor-pointer rounded-[13px] px-3.5 text-[14.5px] font-semibold transition-colors",
                s.key === lead.stage ? "bg-area text-[var(--ct)]" : "bg-soft text-ink hover:bg-ink/10"
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
        {askLost && (
          <div className="mb-5 flex gap-2">
            <Input
              value={lostReason}
              onChange={(e) => setLostReason(e.target.value)}
              placeholder="Motivo da perda (opcional)"
              
            />
            <Button size="sm" type="button" onClick={() => move("perdido", lostReason)}>
              Marcar como perdido
            </Button>
          </div>
        )}
        {lead.stage === "perdido" && lead.lostReason && (
          <p className="-mt-3 mb-5 text-[14px] text-ink-muted">Motivo da perda: {lead.lostReason}</p>
        )}

        {lead.message && (
          <div className="mb-5 rounded-lg bg-ink/[0.03] px-3 py-2.5 text-[14.5px] whitespace-pre-line">
            {lead.message}
          </div>
        )}

        <LeadForm
          lead={lead}
          submitLabel="Salvar"
          onSubmit={(fd) =>
            startTransition(async () => {
              const r = await updateLead(lead.id, fd);
              setMsg({ ok: r.ok, text: r.message });
            })
          }
          pending={isPending}
        />
        {msg && (
          <p className={cn("mt-2 text-[14px]", msg.ok ? "text-money" : "text-coral")}>{msg.text}</p>
        )}

        {/* notas */}
        <section className="mt-6 flex flex-col gap-2">
          <h3 className="text-[14.5px] font-semibold">Histórico</h3>
          <div className="flex gap-2">
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Registrar conversa, próximo passo…"
              
            />
            <Button
              size="sm"
              type="button"
              disabled={isPending || !note.trim()}
              onClick={() =>
                startTransition(async () => {
                  await addLeadNote(lead.id, note);
                  setNote("");
                  loadNotes();
                })
              }
            >
              Anotar
            </Button>
          </div>
          {notes === null ? (
            <p className="text-[14px] text-ink-muted">Carregando…</p>
          ) : notes.length === 0 ? (
            <p className="text-[14px] text-ink-faint">Nada registrado ainda.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {notes.map((n) => (
                <li key={n.id} className="rounded-xl bg-soft px-3.5 py-2.5 text-[14px]">
                  <span className="mr-2 text-[12.5px] tabular-nums text-ink-faint">
                    {new Date(n.createdAt).toLocaleString("pt-BR", {
                      timeZone: "America/Sao_Paulo",
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </span>
                  <span className="whitespace-pre-line">{n.content}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {(lead.utmSource || lead.utmCampaign || lead.pageUrl) && (
          <p className="mt-4 text-[12.5px] text-ink-faint">
            Origem: {[lead.utmSource, lead.utmCampaign, lead.pageUrl].filter(Boolean).join(", ")}
          </p>
        )}

        <button
          type="button"
          onClick={() => {
            if (confirm(`Remover ${lead.name} do funil?`))
              startTransition(async () => {
                await deleteLead(lead.id);
                onClose();
              });
          }}
          className="mt-5 inline-flex cursor-pointer items-center gap-1 text-[13.5px] text-ink-faint hover:text-coral"
        >
          <Trash2 className="h-3 w-3" /> Remover lead
        </button>
      </DialogContent>
    </Dialog>
  );
}

// ─── Formulário (novo e edição) ───────────────────────────────────────────

function LeadForm({
  lead,
  onSubmit,
  submitLabel,
  pending,
}: {
  lead?: LeadCardData;
  onSubmit: (fd: FormData) => void;
  submitLabel: string;
  pending: boolean;
}) {
  return (
    <form action={onSubmit} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nome" name="name" required defaultValue={lead?.name} />
        <Field label="Empresa / organização" name="organization" defaultValue={lead?.organization} />
        <Field label="Telefone / WhatsApp" name="phone" defaultValue={lead?.phone} />
        <Field label="E-mail" name="email" type="email" defaultValue={lead?.email} />
        <Field label="Cargo" name="role" defaultValue={lead?.role} />
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`l-int-${lead?.id ?? "new"}`}>Interesse</Label>
            <Select id={`l-int-${lead?.id ?? "new"}`} name="interest" defaultValue={lead?.interest ?? "palestra"}>
              {Object.entries(LEAD_INTERESTS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`l-src-${lead?.id ?? "new"}`}>Origem</Label>
            <Select id={`l-src-${lead?.id ?? "new"}`} name="source" defaultValue={lead?.source ?? "manual"}>
              {Object.entries(LEAD_SOURCES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <Field label="Valor (R$)" name="value" inputMode="decimal" defaultValue={lead?.value ? String(Number(lead.value)) : ""} />
        <Field label="Data do evento" name="eventDate" type="date" defaultValue={lead?.eventDate} />
        <Field label="Próximo passo" name="nextStep" defaultValue={lead?.nextStep} placeholder="Ex.: enviar proposta" />
        <Field label="Data do próximo passo" name="nextStepDate" type="date" defaultValue={lead?.nextStepDate} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`l-msg-${lead?.id ?? "new"}`}>Contexto</Label>
        <Textarea id={`l-msg-${lead?.id ?? "new"}`} name="message" rows={3} defaultValue={lead?.message ?? ""} />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Salvando…" : submitLabel}
      </Button>
    </form>
  );
}

function Field({
  label,
  name,
  defaultValue,
  ...rest
}: { label: string; name: string; defaultValue?: string | null } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "defaultValue" | "name">) {
  const id = `f-${name}-${useId()}`;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={name} defaultValue={defaultValue ?? ""} {...rest} />
    </div>
  );
}

export function NewLeadDialog() {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) setMsg(null);
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="h-3.5 w-3.5" /> Novo lead
        </Button>
      </DialogTrigger>
      <DialogContent title="Novo lead" className="max-w-2xl">
        <LeadForm
          submitLabel="Adicionar ao funil"
          pending={isPending}
          onSubmit={(fd) =>
            startTransition(async () => {
              const r = await createLead(fd);
              if (r.ok) setOpen(false);
              else setMsg(r.message);
            })
          }
        />
        {msg && <p className="mt-2 text-[14px] text-coral">{msg}</p>}
      </DialogContent>
    </Dialog>
  );
}

// ─── Conectar o site ──────────────────────────────────────────────────────

export function ConnectSiteDialog({ endpoint }: { endpoint: string }) {
  const [copied, setCopied] = useState<string | null>(null);
  const prompt = `Conecte o formulário de contato da landing page ao meu CRM.

Quando o visitante enviar o formulário, faça um POST (fetch) para:
${endpoint}

Cabeçalho: Content-Type: application/json
Corpo (JSON), com estes nomes de campo:
- name (obrigatório): nome da pessoa
- email: e-mail
- phone: WhatsApp/telefone (e-mail ou telefone é obrigatório)
- company: empresa ou organização
- role: cargo
- interest: o que a pessoa procura — use um select com as opções "Palestra", "Consultoria", "Mentoria", "Treinamento", "Outro"
- message: mensagem livre (ex.: tema, público, data prevista do evento)
- utm_source e utm_campaign: leia da URL da página (?utm_source=...&utm_campaign=...), se existirem
- page_url: window.location.href
- website: campo oculto anti-spam. Crie um input com name="website", escondido via CSS (não use type="hidden"), com tabIndex -1 e autoComplete off. Pessoas não preenchem; robôs sim.

A resposta é JSON: { "ok": true } em caso de sucesso, ou { "ok": false, "error": "mensagem" } com status 400.
Em caso de sucesso, mostre uma mensagem de agradecimento ("Recebi seu contato, retorno em breve.") e limpe o formulário.
Em caso de erro, mostre o texto de "error" abaixo do botão, sem apagar o que a pessoa digitou.
Desabilite o botão enquanto envia.`;

  const copy = (text: string, key: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(key);
      setTimeout(() => setCopied(null), 1500);
    });
  };

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Globe className="h-3.5 w-3.5" /> Conectar site
        </Button>
      </DialogTrigger>
      <DialogContent
        title="Conectar o formulário do site"
        description="Cada envio do formulário vira um lead em Novo lead, com aviso no Dashboard."
        className="max-w-2xl"
      >
        <div className="flex flex-col gap-4 text-[14.5px]">
          <div>
            <p className="mb-1.5 font-medium">Endereço que recebe os leads</p>
            <div className="flex gap-2">
              <code className="flex-1 truncate rounded-md border border-border bg-ink/[0.03] px-3 py-2 text-[13.5px]">
                {endpoint}
              </code>
              <Button size="sm" variant="outline" type="button" onClick={() => copy(endpoint, "url")}>
                {copied === "url" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              </Button>
            </div>
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <p className="font-medium">Prompt para colar no Lovable</p>
              <Button size="sm" variant="outline" type="button" onClick={() => copy(prompt, "prompt")}>
                {copied === "prompt" ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" /> Copiar
                  </>
                )}
              </Button>
            </div>
            <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-ink/[0.03] px-3 py-2 text-[13px] leading-relaxed">
              {prompt}
            </pre>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
