"use client";

import { useState, useTransition } from "react";
import { Check, Copy, KeyRound, Plus } from "lucide-react";
import { addMember, regenerateInvite, setMemberActive } from "@/lib/actions/team";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

export interface Member {
  id: number;
  name: string;
  email: string;
  jobTitle: string | null;
  isActive: boolean;
  hasPassword: boolean;
  invitePending: boolean;
}

function LinkBox({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-cream px-3 py-2.5">
      <p className="text-[13.5px] text-ink-muted">
        Link de acesso (vale 7 dias, uso único). Mande para a pessoa: ela mesma cria a senha.
      </p>
      <div className="flex items-center gap-2">
        <Input readOnly value={link} onFocus={(e) => e.currentTarget.select()} className="font-mono text-[13.5px]" />
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={async () => {
            await navigator.clipboard.writeText(link);
            setCopied(true);
          }}
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? "Copiado" : "Copiar"}
        </Button>
      </div>
    </div>
  );
}

export function TeamManager({ members }: { members: Member[] }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [link, setLink] = useState<{ id: number | "new"; url: string } | null>(null);
  const [adding, setAdding] = useState(false);

  return (
    <div className="flex flex-col gap-2">
      <p className="text-[14px] text-ink-muted">
        Colaboradores veem tudo, menos o Financeiro. No Livro, veem vendas e entregas, sem lucro, custos nem impostos. A equipe e a chave do conector do Claude também ficam só com você.
      </p>
      {members.map((m) => (
        <div key={m.id} className="flex flex-col gap-2 rounded-lg border border-border px-3 py-2.5">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{m.name}</p>
              <p className="truncate text-xs text-ink-muted">
                {[m.jobTitle, m.email].filter(Boolean).join(" · ")}
              </p>
            </div>
            <Badge tone={!m.isActive ? "default" : m.hasPassword ? "success" : "warning"}>
              {!m.isActive ? "Desativado" : m.hasPassword ? "Ativo" : "Convite pendente"}
            </Badge>
            {m.isActive && (
              <Button
                size="sm"
                variant="ghost"
                disabled={pending}
                title="Gerar link de acesso (primeiro acesso ou nova senha)"
                onClick={() =>
                  start(async () => {
                    const r = await regenerateInvite(m.id);
                    setMsg(r.message);
                    if (r.link) setLink({ id: m.id, url: r.link });
                  })
                }
              >
                <KeyRound className="h-3.5 w-3.5" /> Link
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              disabled={pending}
              onClick={() => start(() => setMemberActive(m.id, !m.isActive))}
            >
              {m.isActive ? "Desativar" : "Reativar"}
            </Button>
          </div>
          {link?.id === m.id && <LinkBox link={link.url} />}
        </div>
      ))}

      {adding ? (
        <form
          className="flex flex-col gap-3 rounded-lg border border-dashed border-border-strong px-3 py-3"
          action={(fd) =>
            start(async () => {
              const r = await addMember(fd);
              setMsg(r.message);
              if (r.ok) {
                setAdding(false);
                if (r.link) setLink({ id: "new", url: r.link });
              }
            })
          }
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="m-name">Nome</Label>
              <Input id="m-name" name="name" required />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="m-email">E-mail</Label>
              <Input id="m-email" name="email" type="email" required />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="m-title">Cargo</Label>
            <Input id="m-title" name="jobTitle" placeholder="Ex.: Coordenadora de vendas e projetos" />
          </div>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={pending}>
              Cadastrar e gerar link
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)}>
              Cancelar
            </Button>
          </div>
        </form>
      ) : (
        <div>
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            <Plus className="h-4 w-4" /> Adicionar pessoa
          </Button>
        </div>
      )}
      {link?.id === "new" && <LinkBox link={link.url} />}
      {msg && <p className="text-[14px] text-ink-muted">{msg}</p>}
    </div>
  );
}
