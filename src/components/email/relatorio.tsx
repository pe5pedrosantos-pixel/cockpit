"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Feedback, useAction } from "@/components/social/bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Hero } from "@/components/ui/hero";
import { Select } from "@/components/ui/input";
import { continuarEnvio, desmarcarCampanha, duplicarCampanha, retomarCampanha } from "@/lib/actions/email";
import type { MarcaVisual } from "@/lib/email/render";
import type { Numeros } from "@/lib/email/servico";
import type { Bloco } from "@/lib/email/tipos";
import { porcento, quandoFoi } from "./partes";
import { Previa } from "./previa";

interface Pessoa { id: number; email: string; status: string; erro: string | null; abriu: number; clicou: number; saiu: boolean }
const NOME: Record<string, string> = {
  fila: "Na fila", enviando: "Enviando", agendado: "Agendado", enviado: "Enviado", entregue: "Entregue", devolvido: "Voltou", reclamou: "Marcou spam", falhou: "Falhou", cancelado: "Cancelado",
};
const FILTROS: Record<string, (p: Pessoa) => boolean> = {
  Todos: () => true, Abriram: (p) => p.abriu > 0, Clicaram: (p) => p.clicou > 0, "Não abriram": (p) => p.abriu === 0 && ["enviado", "entregue"].includes(p.status), "Saíram da lista": (p) => p.saiu,
  "Com problema": (p) => ["devolvido", "reclamou", "falhou"].includes(p.status),
};

export function Relatorio({ campanha: c, marca, n, links, pessoas }: {
  campanha: { id: number; title: string; status: string; nota: string | null; publico: string; autor: string | null; subject: string; preheader: string; blocks: Bloco[]; quando: string | null; agendada: boolean };
  marca: MarcaVisual & { slug: string };
  n: Numeros;
  links: { url: string; cliques: number; pessoas: number }[];
  pessoas: Pessoa[];
}) {
  const router = useRouter();
  const { pending, msg, run } = useAction();
  const [ver, setVer] = useState("Todos");
  const conteudo = useMemo(() => ({ subject: c.subject, preheader: c.preheader, blocks: c.blocks }), [c.subject, c.preheader, c.blocks]);
  const visual = useMemo(() => marca, [marca]);

  // enquanto envia, esta tela ajuda a esvaziar a fila e atualiza os números
  const vivo = useRef(true);
  const enviando = c.status === "enviando";
  useEffect(() => {
    vivo.current = true;
    if (!enviando) return;
    const gira = async () => {
      while (vivo.current) {
        await new Promise((r) => setTimeout(r, 2500));
        if (!vivo.current) return;
        const r = await continuarEnvio(c.id).catch(() => null);
        if (!vivo.current) return;
        router.refresh();
        if (r?.data?.restam === 0) return;
      }
    };
    void gira();
    return () => void (vivo.current = false);
  }, [enviando, c.id, router]);

  const lista = pessoas.filter(FILTROS[ver]);
  const feitos = n.total - n.fila;
  const titulo = {
    enviando: c.agendada ? "Agendando" : "Enviando", agendada: `Sai em ${c.quando ? quandoFoi(c.quando) : ""}`, parada: "Envio parado", cancelada: "Agendamento cancelado",
  }[c.status] ?? (n.enviados ? `${porcento(n.abriram, n.enviados)} abriram` : "Nenhum e-mail saiu");
  const jaFoi = c.status === "enviada" || n.enviados > 0;

  return (
    <div className="page">
      <Hero
        eyebrow={`${c.title}, ${marca.name}`}
        title={titulo}
        detail={
          c.status === "parada" ? c.nota
            : c.status === "enviando" ? `${feitos} de ${n.total}. Pode sair desta tela: o que faltar continua quando alguém abrir a campanha, ou na rotina da manhã.`
              : c.status === "agendada" ? `${n.agendados} ${n.agendados === 1 ? "pessoa" : "pessoas"}, ${c.publico}. Aprovada por ${c.autor}.`
                : `${n.enviados} enviados para ${c.publico}${c.quando ? `, ${quandoFoi(c.quando)}` : ""}${c.autor ? `, por ${c.autor}` : ""}.`
        }
        actions={
          <>
            {c.status === "parada" && n.fila > 0 && !(c.nota ?? "").startsWith("Cancelando") && <Button disabled={pending} onClick={() => run(() => retomarCampanha(c.id))}>Continuar envio</Button>}
            {c.agendada && ["agendada", "parada", "enviando"].includes(c.status) && <Button variant="outline" disabled={pending} onClick={() => run(() => desmarcarCampanha(c.id))}>{pending ? "Cancelando" : "Cancelar agendamento"}</Button>}
            <Button variant="outline" disabled={pending} onClick={() => run(() => duplicarCampanha(c.id), (r) => r.data && router.push(`/email/campanha/${r.data.id}`))}>Duplicar</Button>
          </>
        }
      >
        {c.status === "enviando" && <div className="mt-6 h-3 overflow-hidden rounded-full bg-white/25" role="progressbar" aria-valuemin={0} aria-valuemax={n.total} aria-valuenow={feitos} aria-label="Progresso do envio"><i className="block h-full rounded-full bg-white transition-[width] duration-500" style={{ width: `${n.total ? (feitos / n.total) * 100 : 0}%` }} /></div>}
      </Hero>
      <Feedback msg={msg} />
      {jaFoi && (
        <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-5">
          {([["Entregues", n.entregues, n.enviados], ["Abriram", n.abriram, n.enviados], ["Clicaram", n.clicaram, n.enviados], ["Saíram da lista", n.sairam, n.enviados], ["Voltaram", n.devolvidos, n.enviados]] as const).map(([k, v, t]) => (
            <div key={k} className="painel"><p className="text-[15px] text-ink-muted">{k}</p><p className="num mt-1">{v}</p><p className="text-[14px] text-ink-muted">{porcento(v, t)}</p></div>
          ))}
        </section>
      )}
      <div className="grid items-start gap-3.5 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-3.5">
          {jaFoi && (
            <section className="painel">
              <h2>Onde clicaram</h2>
              {links.length === 0 ? <p className="text-ink-muted">Nenhum clique ainda.</p> : (
                <ul className="flex flex-col gap-3">
                  {links.map((l) => (
                    <li key={l.url}>
                      <p className="flex justify-between gap-3"><span className="truncate" title={l.url}>{l.url.replace(/^https?:\/\/(www\.)?/, "")}</span><b className="shrink-0">{l.pessoas} {l.pessoas === 1 ? "pessoa" : "pessoas"}</b></p>
                      <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-soft"><i className="cresce block h-full rounded-full bg-area" style={{ width: `${(l.pessoas / links[0].pessoas) * 100}%` }} /></div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          <section className="painel flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="titulo !mb-0">Pessoas</h2>
              <Select className="w-auto" aria-label="Mostrar" value={ver} onChange={(e) => setVer(e.target.value)}>{Object.keys(FILTROS).map((f) => <option key={f}>{f}</option>)}</Select>
            </div>
            {pessoas.length === 500 && <p className="text-[14px] text-ink-muted">Mostrando as primeiras 500.</p>}
            <ul className="rolavel divide-y divide-border !gap-0">
              {lista.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0"><span className="block truncate">{p.email}</span>{p.erro && <span className="block text-[14px] text-coral [overflow-wrap:anywhere]">{p.erro}</span>}</span>
                  <span className="flex shrink-0 flex-wrap justify-end gap-1.5">
                    {p.saiu && <Badge tone="danger">Saiu</Badge>}
                    <Badge tone={["devolvido", "reclamou", "falhou"].includes(p.status) ? "danger" : p.clicou || p.abriu ? "success" : "default"}>{["devolvido", "reclamou", "falhou"].includes(p.status) ? NOME[p.status] : p.clicou ? "Clicou" : p.abriu ? "Abriu" : (NOME[p.status] ?? p.status)}</Badge>
                  </span>
                </li>
              ))}
              {lista.length === 0 && <li className="py-3 text-ink-muted">Ninguém aqui.</li>}
            </ul>
          </section>
        </div>
        <Previa marca={visual} conteudo={conteudo} />
      </div>
      <Link href={`/email?marca=${marca.slug}`} className="self-start text-[15px] font-semibold text-ink-muted hover:text-ink">Voltar para as campanhas</Link>
    </div>
  );
}
