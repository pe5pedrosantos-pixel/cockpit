"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { criarAcesso, desativarAcesso, lembrarAgora, mudarAvisos } from "@/lib/actions/artes";
import type { AvisosArtes } from "@/lib/artes/avisos";
import { Feedback, useAction } from "@/components/social/bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Hero } from "@/components/ui/hero";
import { Input, Label, Select } from "@/components/ui/input";

const TIPO: Record<string, string> = {
  nova_arte: "Arte nova",
  lembrete: "Lembrete de prazo",
  manual: "Lembrete manual",
  convite: "Convite",
  senha: "Senha nova",
};
const quando = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Avisos por e-mail e acessos dos clientes, comandados daqui. */
export function ClientNotices({ dados, isAdmin }: { dados: AvisosArtes; isAdmin: boolean }) {
  const { pending, msg, run } = useAction();
  const [link, setLink] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const nomeDo = (id?: string | null) => dados.clientes.find((c) => c.id === id)?.nome;

  const gerar = (d: { clienteId: string; nome: string; email: string }, depois?: () => void) => {
    setLink(null);
    setCopiado(false);
    run(() => criarAcesso(d), (r) => {
      if (!r.ok || !r.link) return;
      setLink(r.link);
      depois?.();
    });
  };

  return (
    <>
      <Hero
        eyebrow="Avisos e acessos dos clientes"
        title={dados.email_pronto ? "Os clientes são avisados sozinhos" : "E-mails ainda desligados"}
        detail={
          dados.email_pronto
            ? "Assim que a arte chega, e de novo quando faltam 5, 3 e 1 dia para publicar."
            : "Falta o domínio de envio da marca Pedro Santos, em E-mail. Até lá, avise pelo WhatsApp."
        }
      />
      <Feedback msg={msg} />

      {link && (
        <section className="painel">
          <h2>Link de acesso</h2>
          <p className="mb-3 text-ink-muted">Mande só para a pessoa. Ela cria a própria senha. O link não aparece de novo.</p>
          <div className="flex flex-wrap gap-2">
            <Input readOnly value={link} className="min-w-0 flex-1" aria-label="Link de acesso" onFocus={(e) => e.target.select()} />
            <Button
              onClick={async () => {
                await navigator.clipboard.writeText(link);
                setCopiado(true);
              }}
            >
              {copiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copiado ? "Copiado" : "Copiar"}
            </Button>
          </div>
        </section>
      )}

      <div className="grid gap-3.5 lg:grid-cols-2">
        {dados.clientes.map((c) => (
          <section key={c.id} className="painel flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="!mb-0">{c.nome}</h2>
              <label className="flex cursor-pointer items-center gap-2 text-[14.5px]">
                <input type="checkbox" className="h-5 w-5" checked={c.ligado} disabled={pending} onChange={(e) => { const ligado = e.target.checked; run(() => mudarAvisos(c.id, ligado)); }} />
                Avisar por e-mail
              </label>
            </div>
            {c.pessoas.length === 0 ? (
              <p className="text-ink-muted">Ninguém deste cliente tem acesso ainda.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {c.pessoas.map((p) => (
                  <li key={p.email} className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-soft px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="font-semibold">
                        {p.nome} {!p.ativo ? <Badge>Desativado</Badge> : !p.tem_senha && <Badge>Ainda não entrou</Badge>}
                      </p>
                      <p className="text-[14px] text-ink-muted [overflow-wrap:anywhere]">{p.email}</p>
                    </div>
                    {isAdmin && (
                      <div className="flex gap-1.5">
                        <Button size="sm" variant="outline" disabled={pending} onClick={() => gerar({ clienteId: c.id, nome: p.nome, email: p.email })}>
                          {p.ativo ? "Novo link" : "Reativar"}
                        </Button>
                        {p.ativo && (
                          <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => desativarAcesso(p.email))}>Desativar</Button>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <Button variant="outline" className="self-start" disabled={pending || !dados.email_pronto || !c.pessoas.some((p) => p.ativo)} onClick={() => run(() => lembrarAgora(c.id))}>
              Lembrar das pendências agora
            </Button>
          </section>
        ))}
      </div>

      {isAdmin && (
        <section className="painel">
          <h2>Novo acesso de cliente</h2>
          <p className="mb-3 text-ink-muted">
            {dados.email_pronto
              ? "A pessoa recebe o convite por e-mail. O link também aparece aqui, para mandar pelo WhatsApp."
              : "Com os e-mails desligados, o convite não sai sozinho: copie o link e mande pelo WhatsApp."}
          </p>
          <form
            className="grid items-end gap-3 md:grid-cols-[1fr_1fr_1.3fr_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const f = new FormData(form);
              const v = (k: string) => String(f.get(k) ?? "");
              gerar({ clienteId: v("cliente"), nome: v("nome"), email: v("email") }, () => form.reset());
            }}
          >
            <div>
              <Label htmlFor="na-cliente">Cliente</Label>
              <Select id="na-cliente" name="cliente" required defaultValue="">
                <option value="" disabled>Escolha</option>
                {dados.clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </Select>
            </div>
            <div>
              <Label htmlFor="na-nome">Nome</Label>
              <Input id="na-nome" name="nome" required maxLength={120} autoComplete="off" />
            </div>
            <div>
              <Label htmlFor="na-email">E-mail</Label>
              <Input id="na-email" name="email" type="email" required autoComplete="off" />
            </div>
            <Button disabled={pending}>Criar e gerar link</Button>
          </form>
        </section>
      )}

      <section className="painel">
        <h2>Últimos e-mails</h2>
        {dados.envios.length === 0 ? (
          <p className="text-ink-muted">Nenhum e-mail enviado ainda.</p>
        ) : (
          <ul className="flex flex-col">
            {dados.envios.map((v) => (
              <li key={v.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-border py-3 first:border-0 first:pt-0">
                <div className="min-w-0">
                  <p className="font-semibold [overflow-wrap:anywhere]">{v.assunto || TIPO[v.tipo] || v.tipo}</p>
                  <p className="text-[14px] text-ink-muted [overflow-wrap:anywhere]">
                    {[v.pessoa, nomeDo(v.cliente_id), TIPO[v.tipo]].filter(Boolean).join(", ")}
                  </p>
                  {v.situacao === "falhou" && v.erro && <p className="text-[14px] text-coral [overflow-wrap:anywhere]">{v.erro}</p>}
                </div>
                <div className="flex items-center gap-2 text-[14px] text-ink-muted">
                  <Badge tone={v.situacao === "enviado" ? "success" : v.situacao === "falhou" ? "danger" : "default"}>
                    {v.situacao === "enviado" ? "Enviado" : v.situacao === "falhou" ? "Falhou" : "Na fila"}
                  </Badge>
                  {quando(v.criado_em)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
