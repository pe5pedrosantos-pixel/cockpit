"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Bold, Copy, ImagePlus, Link2, Send, Trash2 } from "lucide-react";
import { Feedback, useAction } from "@/components/social/bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Hero } from "@/components/ui/hero";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { apagarCampanha, enviarCampanha, enviarTeste, salvarCampanha } from "@/lib/actions/email";
import type { MarcaVisual } from "@/lib/email/render";
import { conferir, NOME_BLOCO, novoBloco, VARIAVEIS, type Bloco } from "@/lib/email/tipos";
import { quandoFoi } from "./partes";
import { Previa } from "./previa";
import { subirImagem } from "./subir";

interface Props {
  campanha: { id: number; title: string; subject: string; preheader: string; blocks: Bloco[]; segmentId: number | null };
  marca: MarcaVisual & { slug: string; remetente: string | null; fromName: string; replyTo: string | null };
  base: number;
  segmentos: { id: number; name: string; ativos: number }[];
  cabemHoje: number;
  porDia: number;
  falta: string[];
  podeSubir: boolean;
  meuEmail: string;
}

export function Editor(p: Props) {
  const [c, setC] = useState(p.campanha);
  const [salvo, setSalvo] = useState<"salvo" | "salvando" | "erro">("salvo");
  const [erro, setErro] = useState("");
  const [revisando, setRevisando] = useState(false);
  const [testando, setTestando] = useState(false);
  const { pending, msg, run } = useAction();
  const router = useRouter();
  const ultimo = useRef(JSON.stringify(p.campanha));
  const fila = useRef<Promise<unknown>>(Promise.resolve());
  const atual = useRef(c);
  atual.current = c;

  /** Salva o que estiver na tela agora. Um pedido por vez, na ordem. */
  const salvar = useRef(async (): Promise<boolean> => {
    const passo = fila.current.then(async () => {
      const foto = atual.current;
      const txt = JSON.stringify(foto);
      if (txt === ultimo.current) return setSalvo("salvo"), true;
      setSalvo("salvando");
      const r = await salvarCampanha(foto).catch(() => ({ ok: false, message: "Sem conexão. Tentamos de novo na próxima mudança." }));
      if (r.ok) ultimo.current = txt;
      setErro(r.ok ? "" : r.message);
      setSalvo(r.ok ? (JSON.stringify(atual.current) === txt ? "salvo" : "salvando") : "erro");
      return r.ok;
    });
    fila.current = passo;
    return passo;
  }).current;

  useEffect(() => {
    if (JSON.stringify(c) === ultimo.current) return;
    setSalvo("salvando");
    const t = setTimeout(salvar, 700);
    return () => clearTimeout(t);
  }, [c, salvar]);
  useEffect(() => {
    const avisa = (e: BeforeUnloadEvent) => {
      if (JSON.stringify(atual.current) !== ultimo.current) e.preventDefault();
    };
    addEventListener("beforeunload", avisa);
    return () => {
      removeEventListener("beforeunload", avisa);
      void salvar();
    };
  }, [salvar]);

  const conteudo = useMemo(() => ({ subject: c.subject, preheader: c.preheader, blocks: c.blocks }), [c.subject, c.preheader, c.blocks]);
  const marca = useMemo(() => p.marca, [p.marca]);
  const muda = (b: Bloco) => setC({ ...c, blocks: c.blocks.map((x) => (x.id === b.id ? b : x)) });
  const move = (i: number, d: number) => {
    const b = [...c.blocks];
    [b[i], b[i + d]] = [b[i + d], b[i]];
    setC({ ...c, blocks: b });
  };
  const publico = c.segmentId ? p.segmentos.find((s) => s.id === c.segmentId) : { name: "Toda a base", ativos: p.base };

  return (
    <div className="page">
      <Hero
        eyebrow={`Campanha, ${p.marca.name}`}
        title={c.title || "Sem nome"}
        detail={<span role="status">{salvo === "erro" ? erro : salvo === "salvando" ? "Salvando" : "Tudo salvo. Ninguém recebe até você revisar e enviar."}</span>}
        actions={
          <>
            <Button variant="outline" onClick={async () => (await salvar()) && setTestando(true)}>Enviar teste</Button>
            <Button onClick={async () => (await salvar()) && setRevisando(true)}><Send className="h-4 w-4" /> Revisar e enviar</Button>
          </>
        }
      />
      <Feedback msg={msg} />
      <div className="grid items-start gap-3.5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-3.5">
          <section className="painel flex flex-col gap-4">
            <div>
              <Label htmlFor="ed-publico">Para quem</Label>
              <Select id="ed-publico" value={c.segmentId ?? ""} onChange={(e) => setC({ ...c, segmentId: e.target.value ? Number(e.target.value) : null })}>
                <option value="">Toda a base, {p.base} {p.base === 1 ? "pessoa" : "pessoas"}</option>
                {p.segmentos.map((s) => <option key={s.id} value={s.id}>{s.name}, {s.ativos} {s.ativos === 1 ? "pessoa" : "pessoas"}</option>)}
              </Select>
            </div>
            <div>
              <Label htmlFor="ed-assunto">Assunto</Label>
              <Input id="ed-assunto" value={c.subject} maxLength={200} onChange={(e) => setC({ ...c, subject: e.target.value })} placeholder="O que faz a pessoa abrir" />
              <p className="mt-1 text-[14px] text-ink-muted">{c.subject.length} letras. Até 60 aparece inteiro na maioria dos celulares.</p>
            </div>
            <div>
              <Label htmlFor="ed-previa">Prévia, ao lado do assunto</Label>
              <Input id="ed-previa" value={c.preheader} maxLength={200} onChange={(e) => setC({ ...c, preheader: e.target.value })} placeholder="Completa o assunto, sem repetir" />
            </div>
            <details>
              <summary className="cursor-pointer text-[15px] font-semibold text-ink-muted">Nome da campanha e atalhos do texto</summary>
              <div className="mt-3 flex flex-col gap-3">
                <div>
                  <Label htmlFor="ed-nome">Nome, só para vocês</Label>
                  <Input id="ed-nome" value={c.title} maxLength={120} onChange={(e) => setC({ ...c, title: e.target.value })} />
                </div>
                <p className="text-[14.5px] text-ink-muted">
                  Para personalizar: {Object.keys(VARIAVEIS).map((k) => <code key={k} className="mr-1.5 rounded bg-soft px-1.5 py-0.5 text-[13.5px]">{`{{${k}}}`}</code>)}
                  Com reserva, para quem não tem o dado: <code className="rounded bg-soft px-1.5 py-0.5 text-[13.5px]">{"{{primeiro_nome|tudo bem?}}"}</code>
                </p>
              </div>
            </details>
          </section>

          {c.blocks.map((b, i) => (
            <section key={b.id} className="painel flex flex-col gap-3" aria-label={`Bloco ${i + 1}, ${NOME_BLOCO[b.tipo]}`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="titulo !mb-0">{NOME_BLOCO[b.tipo]}</h2>
                <div className="flex">
                  <Icone nome="Subir" fora={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Icone>
                  <Icone nome="Descer" fora={i === c.blocks.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Icone>
                  <Icone nome="Duplicar" onClick={() => setC({ ...c, blocks: c.blocks.toSpliced(i + 1, 0, { ...b, id: novoBloco("divisor").id }) })}><Copy /></Icone>
                  <Icone nome="Apagar bloco" onClick={() => setC({ ...c, blocks: c.blocks.filter((x) => x.id !== b.id) })}><Trash2 /></Icone>
                </div>
              </div>
              <BlocoCampos b={b} muda={muda} podeSubir={p.podeSubir} />
            </section>
          ))}
          <section className="painel">
            <h2>Adicionar</h2>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(NOME_BLOCO) as Bloco["tipo"][]).map((t) => (
                <Button key={t} variant="outline" size="sm" disabled={c.blocks.length >= 60} onClick={() => setC({ ...c, blocks: [...c.blocks, novoBloco(t)] })}>{NOME_BLOCO[t]}</Button>
              ))}
            </div>
          </section>
        </div>
        <div className="min-w-0 xl:sticky xl:top-3.5"><Previa marca={marca} conteudo={conteudo} /></div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={`/email?marca=${p.marca.slug}`} className="text-[15px] font-semibold text-ink-muted hover:text-ink">Voltar para as campanhas</Link>
        <Apagar pending={pending} onClick={() => run(() => apagarCampanha(c.id), (r) => {
          if (!r.ok) return;
          ultimo.current = JSON.stringify(atual.current);
          router.push(`/email?marca=${p.marca.slug}`);
        })} />
      </div>
      {testando && <Teste id={c.id} meuEmail={p.meuEmail} falta={p.falta} fechar={() => setTestando(false)} />}
      {revisando && publico && <Revisao {...p} conteudo={conteudo} publico={publico} id={c.id} fechar={() => setRevisando(false)} foi={() => router.refresh()} />}
    </div>
  );
}

function Icone({ nome, fora, onClick, children }: { nome: string; fora?: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" title={nome} aria-label={nome} disabled={fora} onClick={onClick} className="grid h-10 w-10 cursor-pointer place-items-center rounded-xl text-ink-muted hover:bg-soft hover:text-ink disabled:opacity-30 [&_svg]:h-[18px] [&_svg]:w-[18px]">{children}</button>;
}

function Apagar({ pending, onClick }: { pending: boolean; onClick: () => void }) {
  const [certeza, setCerteza] = useState(false);
  return <Button variant={certeza ? "danger" : "ghost"} size="sm" disabled={pending} onClick={() => (certeza ? onClick() : setCerteza(true))}>{certeza ? "Apagar de vez" : "Apagar rascunho"}</Button>;
}

function BlocoCampos({ b, muda, podeSubir }: { b: Bloco; muda: (b: Bloco) => void; podeSubir: boolean }) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [estado, setEstado] = useState("");
  if (b.tipo === "divisor") return <div className="border-t border-border-strong" />;
  if (b.tipo === "titulo") return <Input value={b.texto} maxLength={300} onChange={(e) => muda({ ...b, texto: e.target.value })} aria-label="Título" className="text-[18px] font-bold" />;
  if (b.tipo === "botao")
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label htmlFor={`${b.id}-t`}>Texto do botão</Label><Input id={`${b.id}-t`} value={b.texto} maxLength={80} onChange={(e) => muda({ ...b, texto: e.target.value })} /></div>
        <div><Label htmlFor={`${b.id}-l`}>Link</Label><Input id={`${b.id}-l`} value={b.link} maxLength={2000} placeholder="https://" onChange={(e) => muda({ ...b, link: e.target.value })} /></div>
      </div>
    );
  if (b.tipo === "imagem")
    return (
      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          <Input value={b.url} maxLength={2000} placeholder="Link da imagem, ou envie o arquivo" aria-label="Link da imagem" onChange={(e) => muda({ ...b, url: e.target.value })} className="min-w-0 flex-1" />
          {podeSubir && (
            <label className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-[13px] border border-border-strong px-4 font-semibold focus-within:outline-3 focus-within:outline-ink">
              <ImagePlus className="h-4 w-4" /> Enviar
              <input type="file" accept="image/png,image/jpeg,image/gif" className="sr-only" onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setEstado("Enviando a imagem");
                try { muda({ ...b, url: await subirImagem(f) }); setEstado(""); } catch (x) { setEstado(x instanceof Error ? x.message : "Falha no envio."); }
              }} />
            </label>
          )}
        </div>
        {estado && <p role="status" className="text-[14px] text-ink-muted">{estado}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label htmlFor={`${b.id}-a`}>O que aparece na imagem</Label><Input id={`${b.id}-a`} value={b.alt} maxLength={300} onChange={(e) => muda({ ...b, alt: e.target.value })} /></div>
          <div><Label htmlFor={`${b.id}-k`}>Link ao clicar, opcional</Label><Input id={`${b.id}-k`} value={b.link} maxLength={2000} placeholder="https://" onChange={(e) => muda({ ...b, link: e.target.value })} /></div>
        </div>
      </div>
    );
  const envolve = (antes: string, depois: string, reserva: string) => {
    const el = area.current!;
    const [i, f] = [el.selectionStart, el.selectionEnd];
    const meio = b.texto.slice(i, f) || reserva;
    muda({ ...b, texto: b.texto.slice(0, i) + antes + meio + depois + b.texto.slice(f) });
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(i + antes.length, i + antes.length + meio.length);
    });
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-1">
        <Icone nome="Negrito" onClick={() => envolve("**", "**", "texto")}><Bold /></Icone>
        <Icone nome="Link" onClick={() => envolve("[", "](https://)", "texto do link")}><Link2 /></Icone>
      </div>
      <Textarea ref={area} value={b.texto} maxLength={b.tipo === "destaque" ? 1500 : 8000} aria-label={NOME_BLOCO[b.tipo]} onChange={(e) => muda({ ...b, texto: e.target.value })} className={b.tipo === "destaque" ? "min-h-[80px] font-semibold" : "min-h-[150px]"} />
    </div>
  );
}

function Teste({ id, meuEmail, falta, fechar }: { id: number; meuEmail: string; falta: string[]; fechar: () => void }) {
  const { pending, msg, run } = useAction();
  return (
    <Dialog open onOpenChange={(a) => !a && fechar()}>
      <DialogContent title="Enviar teste" description="Chega igual ao de verdade, com [Teste] no assunto. Olhe no celular também.">
        <form className="flex flex-col gap-4" onSubmit={(e) => (e.preventDefault(), run(() => enviarTeste(id, String(new FormData(e.currentTarget).get("para") ?? ""))))}>
          <div><Label htmlFor="ts-para">Mandar para</Label><Input id="ts-para" name="para" type="email" required defaultValue={meuEmail} /></div>
          {falta.length > 0 && <Feedback msg={{ ok: false, text: falta[0] }} />}
          <Feedback msg={msg} />
          <Button disabled={pending || falta.length > 0}>{pending ? "Enviando" : "Enviar teste"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Revisao({ id, conteudo, publico, marca, cabemHoje, porDia, falta, fechar, foi }: Props & {
  id: number; conteudo: { subject: string; preheader: string; blocks: Bloco[] }; publico: { name: string; ativos: number }; fechar: () => void; foi: () => void;
}) {
  const [agendar, setAgendar] = useState(false);
  const [quando, setQuando] = useState("");
  const { pending, msg, run } = useAction();
  const itens = conferir(conteudo);
  const cabe = agendar ? porDia : cabemHoje;
  const trava = [
    ...falta,
    ...itens.filter((f) => f.grave).map((f) => f.texto),
    ...(publico.ativos === 0 ? ["Ninguém neste público pode receber."] : publico.ativos > cabe ? [`São ${publico.ativos} pessoas e ${agendar ? "cabem por dia" : "hoje cabem"} ${cabe}. Use um segmento menor ou aumente o plano.`] : []),
  ];
  // o horário escolhido é sempre o de Brasília, esteja a pessoa onde estiver
  const iso = quando ? `${quando}:00-03:00` : null;
  return (
    <Dialog open onOpenChange={(a) => !a && !pending && fechar()}>
      <DialogContent title={`Enviar para ${publico.ativos} ${publico.ativos === 1 ? "pessoa" : "pessoas"}`} className="max-w-xl">
        <div className="flex flex-col gap-4">
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 rounded-2xl bg-soft p-4 text-[15px]">
            {[["Público", publico.name], ["Assunto", conteudo.subject || "Sem assunto"], ["Sai de", marca.remetente ? `${marca.fromName}, ${marca.remetente}` : "Sem remetente"], ["Respostas", marca.replyTo ?? "Sem endereço"]].map(([k, v]) => (
              <div key={k} className="contents"><dt className="text-ink-muted">{k}</dt><dd className="font-semibold [overflow-wrap:anywhere]">{v}</dd></div>
            ))}
          </dl>
          {trava.length > 0 && <div className="rounded-2xl bg-attention-bg p-4 text-coral"><b>Falta resolver</b><ul className="mt-1 list-disc pl-5">{trava.map((t) => <li key={t}>{t}</li>)}</ul></div>}
          {itens.some((f) => !f.grave) && <ul className="list-disc pl-5 text-[15px] text-ink-muted">{itens.filter((f) => !f.grave).map((f) => <li key={f.texto}>{f.texto}</li>)}</ul>}
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 font-semibold"><input type="checkbox" className="h-[18px] w-[18px] accent-[var(--c)]" checked={agendar} onChange={(e) => setAgendar(e.target.checked)} /> Agendar</label>
            {agendar && <div><Label htmlFor="rv-q">Dia e hora, de Brasília</Label><Input id="rv-q" type="datetime-local" value={quando} onChange={(e) => setQuando(e.target.value)} /></div>}
          </div>
          <Feedback msg={msg?.ok ? null : msg} />
          <Button disabled={pending || trava.length > 0 || (agendar && !iso)} onClick={() => run(() => enviarCampanha(id, agendar ? iso : null), (r) => r.ok && foi())}>
            {pending ? "Colocando na fila" : agendar ? (iso ? `Agendar para ${quandoFoi(iso)}` : "Escolha o dia e a hora") : `Enviar agora para ${publico.ativos}`}
          </Button>
          {!agendar && <p className="text-[14px] text-ink-muted">Depois de enviado não dá para voltar.</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
