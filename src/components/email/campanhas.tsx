"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Feedback, useAction } from "@/components/social/bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { criarCampanha } from "@/lib/actions/email";
import type { Numeros } from "@/lib/email/servico";
import { MODELOS } from "@/lib/email/tipos";
import { cn } from "@/lib/utils";
import { porcento, quandoFoi, StatusCampanha, Vazio } from "./partes";

export function NovaCampanha({ brandId }: { brandId: number }) {
  const [modelo, setModelo] = useState(MODELOS[0].key);
  const { pending, msg, run } = useAction();
  const router = useRouter();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline"><Plus className="h-4 w-4" /> Nova campanha</Button>
      </DialogTrigger>
      <DialogContent title="Nova campanha" description="O nome é só para vocês. Quem recebe vê o assunto.">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const nome = String(new FormData(e.currentTarget).get("nome") ?? "");
            run(() => criarCampanha(brandId, nome, modelo), (r) => r.ok && r.data && router.push(`/email/campanha/${r.data.id}`));
          }}
        >
          <div>
            <Label htmlFor="nc-nome">Nome da campanha</Label>
            <Input id="nc-nome" name="nome" required maxLength={120} placeholder="Lançamento do livro, janeiro" autoFocus />
          </div>
          <fieldset>
            <legend className="mb-1.5 text-[14px] font-semibold text-ink-muted">Começar com</legend>
            <div className="grid grid-cols-2 gap-2">
              {MODELOS.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  aria-pressed={modelo === m.key}
                  onClick={() => setModelo(m.key)}
                  className={cn("cursor-pointer rounded-2xl p-3.5 text-left transition-shadow", modelo === m.key ? "bg-area/15 shadow-[inset_0_0_0_2.5px_var(--c)]" : "bg-soft hover:bg-area/10")}
                >
                  <b className="block text-[15.5px]">{m.nome}</b>
                  <span className="text-[14px] text-ink-muted">{m.resumo}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <Feedback msg={msg?.ok ? null : msg} />
          <Button disabled={pending}>{pending ? "Criando" : "Criar e escrever"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface CampanhaItem {
  id: number; title: string; subject: string; status: string; nota: string | null; quando: string; publico: string; autor: string | null; n: Numeros | null;
}

export function Campanhas({ campanhas }: { campanhas: CampanhaItem[] }) {
  if (campanhas.length === 0)
    return <Vazio titulo="Nenhuma campanha ainda">Crie a primeira em Nova campanha. Dá para escrever e ver a prévia mesmo antes de ligar o envio.</Vazio>;
  return (
    <section className="grid gap-3">
      {campanhas.map((c) => {
        const verbo = { rascunho: "Mexida em", agendada: "Sai em", enviada: "Saiu em", cancelada: "Sairia em" }[c.status] ?? "Desde";
        return (
          <Link key={c.id} href={`/email/campanha/${c.id}`} prefetch={false} className="painel grid items-center gap-4 transition-transform duration-300 hover:-translate-y-0.5 md:grid-cols-[minmax(0,1fr)_auto]">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="titulo [overflow-wrap:anywhere]">{c.title}</h2>
                <StatusCampanha status={c.status} />
              </div>
              <p className="mt-1 truncate text-[15px] text-ink-muted">{c.subject || "Sem assunto"}</p>
              <p className="mt-1 text-[14px] text-ink-muted">
                {c.publico}. {verbo} {quandoFoi(c.quando)}{c.autor ? `, por ${c.autor}` : ""}
              </p>
              {c.status === "parada" && c.nota && <p className="mt-1 text-[14px] text-coral">{c.nota}</p>}
            </div>
            {c.n && c.n.enviados > 0 && (
              <dl className="flex gap-6">
                {[["Enviados", c.n.enviados.toLocaleString("pt-BR")], ["Abriram", porcento(c.n.abriram, c.n.enviados)], ["Clicaram", porcento(c.n.clicaram, c.n.enviados)]].map(([k, v]) => (
                  <div key={k} className="flex flex-col-reverse">
                    <dt className="text-[14px] text-ink-muted">{k}</dt>
                    <dd className="text-[26px] font-extrabold leading-tight tracking-[-0.04em]">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </Link>
        );
      })}
    </section>
  );
}
