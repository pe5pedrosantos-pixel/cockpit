"use client";

import { useState } from "react";
import { Check, Copy, ImagePlus } from "lucide-react";
import { Feedback, useAction } from "@/components/social/bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { conferirDominio, escolherDominio, guardarChave, religarRetorno, retomarMarca, salvarMarca } from "@/lib/actions/email";
import type { Registro } from "@/lib/email/resend";
import { PLATAFORMAS } from "@/lib/email/tipos";
import { cn } from "@/lib/utils";
import { subirImagem } from "./subir";

export interface MarcaDados {
  id: number; name: string; color: string; logoUrl: string | null; provider: string | null; chave: string | null; retorno: boolean; domain: string | null; domainStatus: string | null;
  registros: Registro[]; fromName: string | null; fromLocal: string | null; replyTo: string | null; footerAddress: string | null; footerReason: string | null; dailyLimit: number;
  paused: boolean; pauseReason: string | null; testada: boolean;
}

export function MarcaPainel({ marca: m, admin, falta, podeSubir }: { marca: MarcaDados; admin: boolean; falta: string[]; podeSubir: boolean }) {
  const { pending, msg, run } = useAction();
  const [provider, setProvider] = useState(m.provider);
  const [logo, setLogo] = useState(m.logoUrl ?? "");
  const [subindo, setSubindo] = useState("");
  const [cor, setCor] = useState(m.color);
  const verificado = m.domainStatus === "verified" || (m.registros.length > 0 && m.registros.filter((r) => r.record === "SPF" || r.record === "DKIM").every((r) => r.status === "verified"));

  if (!admin)
    return (
      <section className="painel">
        <h2>{falta.length ? "Ainda não dá para enviar" : "Pronta para enviar"}</h2>
        <p className="text-ink-muted">{falta.length ? falta.join(" ") : `Sai de ${m.fromLocal}@${m.domain}, com respostas para ${m.replyTo}.`} O Pedro cuida desta parte.</p>
      </section>
    );

  return (
    <>
      <Feedback msg={msg} />
      {m.paused && (
        <section className="painel flex flex-col items-start gap-3" role="alert">
          <h2 className="!mb-0 text-coral">Os envios desta marca estão parados</h2>
          <p>{m.pauseReason} Limpe a base antes de liberar: tire quem veio dessa origem.</p>
          <Button variant="outline" disabled={pending} onClick={() => run(() => retomarMarca(m.id))}>Já resolvi, liberar envios</Button>
        </section>
      )}
      <form
        className="grid gap-3.5 lg:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const v = (k: string) => String(f.get(k) ?? "");
          run(() =>
            salvarMarca({
              id: m.id, name: v("name"), color: cor, logoUrl: logo, provider: provider as "resend" | "sendgrid" | "rd" | null, fromName: v("fromName"), fromLocal: v("fromLocal"), replyTo: v("replyTo"),
              footerAddress: v("footerAddress"), footerReason: v("footerReason"), dailyLimit: Number(v("dailyLimit")) || 100,
            })
          );
        }}
      >
        <section className="painel flex flex-col gap-4 lg:col-span-2">
          <h2 className="!mb-0">Por onde esta marca envia</h2>
          <div className="grid gap-2 sm:grid-cols-3" role="group" aria-label="Plataforma de envio">
            {PLATAFORMAS.map((p) => (
              <button
                key={p.key}
                type="button"
                aria-pressed={provider === p.key}
                onClick={() => setProvider(p.key)}
                className={cn("cursor-pointer rounded-2xl p-4 text-left", provider === p.key ? "bg-area/15 shadow-[inset_0_0_0_2.5px_var(--c)]" : "bg-soft hover:bg-area/10")}
              >
                <b className="block text-[16px]">{p.nome}</b>
                <span className="text-[14.5px] text-ink-muted">{p.resumo}</span>
              </button>
            ))}
          </div>
          {provider !== m.provider && <p className="text-[15px] text-ink-muted">Salve a marca para trocar a plataforma.</p>}
        </section>

        {provider !== "rd" && (
          <section className="painel flex flex-col gap-4">
            <h2 className="!mb-0">Remetente</h2>
            <div>
              <Label htmlFor="mc-fn">Nome que aparece</Label>
              <Input id="mc-fn" name="fromName" defaultValue={m.fromName ?? ""} maxLength={80} />
            </div>
            <div>
              <Label htmlFor="mc-fl">Endereço</Label>
              <div className="flex items-center gap-2">
                <Input id="mc-fl" name="fromLocal" defaultValue={m.fromLocal ?? ""} maxLength={60} placeholder="contato" className="min-w-0 flex-1" />
                <span className="truncate text-ink-muted">@{m.domain ?? "domínio de envio"}</span>
              </div>
            </div>
            <div>
              <Label htmlFor="mc-rt">As respostas vão para</Label>
              <Input id="mc-rt" name="replyTo" type="email" defaultValue={m.replyTo ?? ""} maxLength={160} />
            </div>
            <div>
              <Label htmlFor="mc-dl">Limite de envios por dia</Label>
              <Input id="mc-dl" name="dailyLimit" type="number" min={1} max={100000} defaultValue={m.dailyLimit} className="w-40" />
              <p className="mt-1 text-[14px] text-ink-muted">No Resend grátis são 100. Aumente aqui quando mudar de plano.</p>
            </div>
          </section>
        )}
        <section className={cn("painel flex flex-col gap-4", provider === "rd" && "lg:col-span-2")}>
          <h2 className="!mb-0">Visual e rodapé</h2>
          <div className="grid grid-cols-[1fr_auto] gap-3">
            <div>
              <Label htmlFor="mc-nome">Nome da marca</Label>
              <Input id="mc-nome" name="name" defaultValue={m.name} required maxLength={80} />
            </div>
            <div>
              <Label htmlFor="mc-cor">Cor</Label>
              <Input id="mc-cor" type="color" className="w-16 p-1.5" value={cor} onChange={(e) => setCor(e.target.value)} />
            </div>
          </div>
          <div>
            <Label htmlFor="mc-logo">Logo</Label>
            <div className="flex gap-2">
              <Input id="mc-logo" value={logo} onChange={(e) => setLogo(e.target.value)} placeholder="Link da imagem, ou envie o arquivo" className="min-w-0 flex-1" />
              {podeSubir && (
                <label className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-[13px] border border-border-strong px-4 font-semibold focus-within:outline-3 focus-within:outline-ink">
                  <ImagePlus className="h-4 w-4" /> Enviar
                  <input type="file" accept="image/png,image/jpeg,image/gif" className="sr-only" onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setSubindo("Enviando a imagem");
                    try { setLogo(await subirImagem(f)); setSubindo("Imagem pronta. Falta salvar a marca."); } catch (x) { setSubindo(x instanceof Error ? x.message : "Falha no envio."); }
                  }} />
                </label>
              )}
            </div>
            {subindo && <p className="mt-1 text-[14px] text-ink-muted" role="status">{subindo}</p>}
          </div>
          <div>
            <Label htmlFor="mc-fr">Por que a pessoa recebe</Label>
            <Textarea id="mc-fr" name="footerReason" defaultValue={m.footerReason ?? ""} maxLength={300} className="min-h-[60px]" />
          </div>
          <div>
            <Label htmlFor="mc-fa">Endereço da empresa, no rodapé</Label>
            <Input id="mc-fa" name="footerAddress" defaultValue={m.footerAddress ?? ""} maxLength={300} placeholder="Rua, número, cidade" />
          </div>
        </section>
        <Button disabled={pending} className="justify-self-start lg:col-span-2">{pending ? "Salvando" : "Salvar marca"}</Button>
      </form>

      {m.provider === "resend" && (
        <section className="painel flex flex-col gap-6">
          <h2 className="!mb-0">Ligar o Resend</h2>
          <Passo n={1} feito={!!m.chave && m.retorno} titulo="Chave da conta">
            {m.chave !== null ? (
              <p className="text-ink-muted">Guardada, final {m.chave}. {m.retorno ? "O retorno de aberturas, cliques e devoluções está ligado." : "Falta ligar o retorno de resultados."}</p>
            ) : (
              <p className="text-ink-muted">No Resend, abra API Keys, crie uma chave com permissão <b>Full access</b> e cole aqui. Ela é conferida, guardada com cifra e nunca aparece de novo.</p>
            )}
            <form className="flex flex-wrap gap-2" onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              run(() => guardarChave(m.id, String(new FormData(form).get("chave") ?? "")), (r) => r.ok && form.reset());
            }}>
              <Input name="chave" type="password" required autoComplete="off" placeholder="re_..." aria-label="Chave do Resend" className="min-w-0 max-w-md flex-1" />
              <Button variant={m.chave !== null ? "outline" : "default"} disabled={pending}>{m.chave !== null ? "Trocar chave" : "Conferir e guardar"}</Button>
              {m.chave !== null && !m.retorno && <Button type="button" disabled={pending} onClick={() => run(() => religarRetorno(m.id))}>Ligar retorno</Button>}
            </form>
          </Passo>
          <Passo n={2} feito={!!m.domain} titulo="Domínio de envio">
            <p className="text-ink-muted">
              Use um subdomínio só para campanhas, como <b>news.suaempresa.com</b>. Assim o e-mail do dia a dia não é afetado.
            </p>
            {m.chave !== null && (
              <form className="flex flex-wrap gap-2" onSubmit={(e) => (e.preventDefault(), run(() => escolherDominio(m.id, String(new FormData(e.currentTarget).get("dominio") ?? ""))))}>
                <Input name="dominio" required defaultValue={m.domain ?? ""} placeholder="news.suaempresa.com" aria-label="Domínio de envio" className="min-w-0 max-w-md flex-1" />
                <Button variant={m.domain ? "outline" : "default"} disabled={pending}>{m.domain ? "Trocar" : "Usar este domínio"}</Button>
              </form>
            )}
          </Passo>
          <Passo n={3} feito={verificado} titulo="Registros no DNS">
            {m.registros.length === 0 ? (
              <p className="text-ink-muted">Aparecem aqui depois que você escolher o domínio.</p>
            ) : (
              <>
                <p className="text-ink-muted">Crie estes registros onde o domínio é administrado. Não apague nem troque os que já existem lá.</p>
                <ul className="flex flex-col gap-2">{m.registros.map((r, i) => <RegistroLinha key={i} r={r} />)}</ul>
                <Button className="self-start" disabled={pending} onClick={() => run(() => conferirDominio(m.id))}>{pending ? "Conferindo" : "Já criei, conferir"}</Button>
              </>
            )}
          </Passo>
          <Passo n={4} feito={m.testada} titulo="Primeiro teste">
            <p className="text-ink-muted">Crie uma campanha e use Enviar teste para você mesmo antes de mandar para a base.</p>
          </Passo>
        </section>
      )}
      {m.provider === "sendgrid" && (
        <section className="painel"><h2>SendGrid</h2><p className="max-w-[60ch] text-ink-muted">A base, os segmentos e as campanhas desta marca já podem ser montados. O envio pelo SendGrid ainda precisa ser ligado no cockpit.</p></section>
      )}
      {m.provider === "rd" && (
        <section className="painel"><h2>RD Marketing</h2><p className="max-w-[60ch] text-ink-muted">A base não é copiada para cá: com duas listas, quem sai de uma continuaria recebendo pela outra. Os resultados do RD ainda vão ser ligados ao cockpit.</p></section>
      )}
    </>
  );
}

function Passo({ n, feito, titulo, children }: { n: number; feito: boolean; titulo: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[36px_minmax(0,1fr)] gap-4">
      <span className={cn("grid h-9 w-9 place-items-center rounded-xl font-bold", feito ? "bg-money/15 text-money" : "bg-soft")}>{feito ? <Check className="h-5 w-5" aria-label="Feito" /> : n}</span>
      <div className="flex min-w-0 flex-col gap-3">
        <h3 className="text-[17px] font-bold leading-9">{titulo}</h3>
        {children}
      </div>
    </div>
  );
}

function RegistroLinha({ r }: { r: Registro }) {
  const [copiado, setCopiado] = useState("");
  const copia = async (nome: string, v: string) => {
    await navigator.clipboard.writeText(v).then(() => setCopiado(nome), () => setCopiado(""));
  };
  const estado: [string, "success" | "danger" | "default"] = r.status === "verified" ? ["Certo", "success"] : r.status === "failed" ? ["Não encontrado", "danger"] : ["Esperando", "default"];
  return (
    <li className="grid gap-2 rounded-2xl bg-soft p-4 md:grid-cols-[110px_minmax(0,1fr)_minmax(0,1.6fr)_auto] md:items-center">
      <span className="font-bold">{r.type}{r.priority !== undefined && <span className="block text-[14px] font-normal text-ink-muted">Prioridade {r.priority}</span>}</span>
      {[["Nome", r.name], ["Valor", r.value]].map(([k, v]) => (
        <button key={k} type="button" onClick={() => copia(k, v)} className="flex min-h-10 min-w-0 cursor-pointer items-center gap-2 rounded-xl bg-paper px-3 text-left" aria-label={`Copiar ${k.toLowerCase()}: ${v.slice(0, 60)}`}>
          <span className="min-w-0 flex-1 truncate font-mono text-[14px]">{v}</span>
          {copiado === k ? <Check className="h-4 w-4 shrink-0 text-money" /> : <Copy className="h-4 w-4 shrink-0 text-ink-muted" />}
        </button>
      ))}
      <Badge tone={estado[1]} className="justify-self-start">{estado[0]}</Badge>
    </li>
  );
}
