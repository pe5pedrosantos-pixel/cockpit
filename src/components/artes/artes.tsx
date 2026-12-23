"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { upload } from "@vercel/blob/client";
import { Check } from "lucide-react";
import { aprovar, mandarRecado, pedirMudanca } from "@/lib/actions/artes-cliente";
import type { Peca, Recado } from "@/lib/artes/servico";
import { dataHora, diaMes, diaSemana, minutos, prazo } from "@/lib/artes/regras";
import { Galeria } from "@/components/artes/galeria";
import { Gravador, type Gravacao } from "@/components/artes/gravador";
import { Feedback, useAction } from "@/components/social/bits";
import { Seg } from "@/components/motion/seg";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { Hero } from "@/components/ui/hero";
import { Label, Textarea } from "@/components/ui/input";

const ABAS = [
  { k: "aprovar", nome: "Para aprovar", status: ["aprovacao"], vazio: "Nada esperando você. Quando chegar arte nova, avisamos por e-mail." },
  { k: "ajuste", nome: "Em ajuste", status: ["ajuste"], vazio: "Nenhuma arte em ajuste agora." },
  { k: "aprovadas", nome: "Aprovadas", status: ["aprovado", "publicado"], vazio: "As artes que você aprovar ficam guardadas aqui." },
] as const;
type Aba = (typeof ABAS)[number]["k"];
type Run = ReturnType<typeof useAction>["run"];

export function Artes({ pecas, hoje, cliente, clienteId }: { pecas: Peca[]; hoje: string; cliente: string; clienteId: string }) {
  const ver = useSearchParams().get("ver");
  const alvo = pecas.find((p) => p.id === ver);
  const [aba, setAba] = useState<Aba>(() => ABAS.find((a) => alvo && (a.status as readonly string[]).includes(alvo.status))?.k ?? "aprovar");
  const [marcadas, setMarcadas] = useState<string[]>([]);
  const [confere, setConfere] = useState(false);
  const [festa, setFesta] = useState(false);
  const { pending, msg, run } = useAction();
  const topo = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ver) document.getElementById(`arte-${ver}`)?.scrollIntoView({ block: "start" });
  }, [ver]);
  useEffect(() => {
    if (!festa) return;
    const t = setTimeout(() => setFesta(false), 4200);
    return () => clearTimeout(t);
  }, [festa]);

  const da = (k: Aba) => pecas.filter((p) => (ABAS.find((a) => a.k === k)!.status as readonly string[]).includes(p.status));
  const fila = da("aprovar");
  const lista = aba === "aprovadas" ? [...da(aba)].reverse() : da(aba);
  const lote = fila.filter((p) => marcadas.includes(p.id));
  const n = fila.length;

  const aprova = (l: Peca[]) =>
    run(() => aprovar(l.map((p) => ({ pecaId: p.id, versaoId: p.versao.id }))), (r) => {
      setConfere(false);
      if (r.ok) {
        setMarcadas([]);
        if (l.length === n) setFesta(true);
      }
      topo.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });

  return (
    <div className="page">
      {festa && <Festa />}
      <Hero
        eyebrow={cliente}
        title={n === 0 ? "Tudo respondido por aqui" : n === 1 ? "1 arte para aprovar" : `${n} artes para aprovar`}
        detail={n > 0 ? (fila[0].data ? `${n > 1 ? "A primeira: " : ""}${prazo(fila[0].data, hoje).texto.replace(/^./, (c) => (n > 1 ? c.toLowerCase() : c))}, ${diaSemana(fila[0].data)}.` : undefined) : "Quando chegar arte nova, avisamos por e-mail."}
      >
        <div className="mt-6" ref={topo}>
          <Seg label="Situação das artes">
            {ABAS.map((a) => (
              <button key={a.k} type="button" aria-pressed={aba === a.k} onClick={() => setAba(a.k)}>
                {a.nome} {da(a.k).length > 0 && <span className="tabular-nums opacity-70">{da(a.k).length}</span>}
              </button>
            ))}
          </Seg>
        </div>
      </Hero>
      <Feedback msg={msg} />

      {lista.length === 0 && <p className="painel text-[17px] text-ink-muted">{ABAS.find((a) => a.k === aba)!.vazio}</p>}
      {lista.map((p) => (
        <Cartao
          key={`${p.id}-${p.versao.id}-${p.status}`}
          p={p}
          hoje={hoje}
          clienteId={clienteId}
          pending={pending}
          run={run}
          marcada={marcadas.includes(p.id)}
          marcar={n > 1 ? () => setMarcadas((m) => (m.includes(p.id) ? m.filter((x) => x !== p.id) : [...m, p.id])) : undefined}
          aprova={() => aprova([p])}
        />
      ))}

      {aba === "aprovar" && lote.length > 0 && (
        <div className="lote">
          <p className="font-bold">{lote.length === 1 ? "1 arte marcada" : `${lote.length} artes marcadas`}</p>
          <div className="flex gap-2">
            <button type="button" className="h-12 cursor-pointer px-3 font-semibold" onClick={() => setMarcadas([])}>Limpar</button>
            <button type="button" className="sim" disabled={pending} onClick={() => setConfere(true)}>Aprovar juntas</button>
          </div>
        </div>
      )}
      <Dialog open={confere} onOpenChange={setConfere}>
        <DialogContent title={lote.length === 1 ? "Aprovar esta arte?" : `Aprovar estas ${lote.length} artes?`}>
          <ul className="mb-5">
            {lote.map((p) => (
              <li key={p.id} className="border-t border-border py-3 first:border-0"><b>{p.titulo}</b><span className="block text-ink-muted">{diaSemana(p.data)}</span></li>
            ))}
          </ul>
          <div className="flex justify-end gap-2">
            <DialogClose asChild><Button variant="subtle">Voltar</Button></DialogClose>
            <Button disabled={pending} onClick={() => aprova(lote)}>{pending ? "Aprovando" : "Aprovar"}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const maiuscula = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

function Cartao({ p, hoje, clienteId, pending, run, marcada, marcar, aprova }: {
  p: Peca;
  hoje: string;
  clienteId: string;
  pending: boolean;
  run: Run;
  marcada: boolean;
  marcar?: () => void;
  aprova: () => void;
}) {
  const [janela, setJanela] = useState<"mudar" | "recado" | null>(null);
  const [inteira, setInteira] = useState(false);
  const pr = prazo(p.data, hoje);
  const espera = p.status === "aprovacao";
  const longa = p.legenda.length > 320;
  return (
    <article id={`arte-${p.id}`} className="pc" data-on={espera && marcada ? 1 : undefined} aria-label={p.titulo}>
      <Galeria midias={p.versao.midias} titulo={p.titulo} formato={p.formato} />
      <div className="lado">
        <header>
          <p className="mb-2.5 flex flex-wrap items-center gap-2">
            {p.status === "publicado" ? <Badge tone="success">Publicada</Badge> : p.status === "aprovado" ? <Badge tone="success">Aprovada</Badge> : <Badge tone={espera && pr.perto ? "danger" : "default"}>{espera ? pr.texto : "Em ajuste"}</Badge>}
            {p.versao.n > 1 && espera && <Badge tone="primary">Versão {p.versao.n}, ajustada</Badge>}
          </p>
          <h2>{p.titulo}</h2>
          <p className="mt-2 text-ink-muted">{[diaSemana(p.data), p.rede, p.formato].filter(Boolean).join(", ")}</p>
        </header>

        {p.legenda && (
          <div>
            <h3 className="mb-1 font-bold">Legenda</h3>
            <p className={`legenda-txt ${longa && !inteira ? "fecha" : ""}`}>{p.legenda}</p>
            {longa && <button type="button" className="min-h-11 cursor-pointer font-semibold underline" aria-expanded={inteira} onClick={() => setInteira(!inteira)}>{inteira ? "Mostrar menos" : "Ler tudo"}</button>}
          </div>
        )}
        {p.cta && <p><b className="block">Chamada</b>{p.cta}</p>}

        {p.status === "ajuste" && p.decisao && <p className="font-semibold">{p.decisao.por === "você" ? "Você pediu" : `${p.decisao.por} pediu`} mudança em {diaMes(p.decisao.em)}. A arte volta para aprovação quando estiver pronta.</p>}
        {(p.status === "aprovado" || p.status === "publicado") && p.decisao && (
          <p className="font-semibold">
            {maiuscula(p.decisao.por)} aprovou em {diaMes(p.decisao.em)}.{" "}
            {p.link && <a href={p.link} target="_blank" rel="noreferrer" className="underline">Ver a publicação</a>}
          </p>
        )}

        {p.recados.length > 0 && (
          <div className="flex flex-col gap-2">{p.recados.map((r) => <Fala key={r.id} r={r} atual={p.versao.n} />)}</div>
        )}

        <div className="mt-auto flex flex-col gap-2">
          {espera && (
            <>
              <div className="flex flex-wrap gap-2">
                <Button size="lg" className="flex-1" disabled={pending} onClick={aprova}><Check className="h-5 w-5" /> Aprovar</Button>
                <Button size="lg" variant="outline" className="flex-1" disabled={pending} onClick={() => setJanela("mudar")}>Pedir mudança</Button>
              </div>
              {marcar && (
                <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
                  <input type="checkbox" checked={marcada} onChange={marcar} className="h-6 w-6 accent-[#15161a] dark:accent-[#ffc43a]" /> Aprovar junto com outras
                </label>
              )}
            </>
          )}
          {p.status !== "publicado" && <button type="button" className="min-h-11 cursor-pointer self-start font-semibold text-ink-muted underline underline-offset-4 hover:text-ink" onClick={() => setJanela("recado")}>{espera ? "Deixar um recado sem decidir" : "Deixar um recado"}</button>}
        </div>
      </div>
      {janela && <Escrever p={p} tipo={janela} clienteId={clienteId} run={run} pending={pending} fechar={() => setJanela(null)} />}
    </article>
  );
}

function Fala({ r, atual }: { r: Recado; atual: number }) {
  return (
    <div className="fala" data-eu={r.doCliente ? 1 : undefined}>
      <small>{r.autor}, {dataHora(r.em)}{r.versao && r.versao < atual ? `, na versão ${r.versao}` : ""}</small>
      {r.texto && <p className="whitespace-pre-line">{r.texto}</p>}
      {r.gostei && <p className="mt-1.5 whitespace-pre-line"><b>Gostou:</b> {r.gostei}</p>}
      {r.audio && <audio controls preload="none" src={r.audio} aria-label={`Áudio de ${r.autor}${r.segundos ? `, ${minutos(r.segundos)}` : ""}`} />}
    </div>
  );
}

function Escrever({ p, tipo, clienteId, run, pending, fechar }: { p: Peca; tipo: "mudar" | "recado"; clienteId: string; run: Run; pending: boolean; fechar: () => void }) {
  const [texto, setTexto] = useState("");
  const [gostei, setGostei] = useState("");
  const [audio, setAudio] = useState<Gravacao | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const enviado = useRef<{ de: Blob; url: string } | null>(null);
  const mudar = tipo === "mudar";
  const sujo = Boolean(texto.trim() || gostei.trim() || audio || ocupado);
  const [sair, setSair] = useState(false);

  const enviar = () => {
    if (!texto.trim() && !audio) return setErro(mudar ? "Escreva ou grave o que precisa mudar." : "Escreva ou grave o recado.");
    setErro("");
    run(async () => {
      let a: { url: string; segundos: number } | null = null;
      if (audio) {
        try {
          // o áudio que já subiu não sobe de novo se a resposta falhar
          if (enviado.current?.de !== audio.blob) {
            const tipo = audio.blob.type.split(";")[0] || "audio/webm";
            const { url } = await upload(`cliente/${clienteId}/audios/recado.${tipo.split("/")[1].replace("x-", "")}`, audio.blob, { access: "public", handleUploadUrl: "/api/artes/upload", contentType: tipo });
            enviado.current = { de: audio.blob, url };
          }
          a = { url: enviado.current!.url, segundos: audio.segundos };
        } catch {
          setErro("O áudio não subiu. Confira a internet e tente de novo.");
          return { ok: false, message: "" };
        }
      }
      const r = mudar ? await pedirMudanca({ pecaId: p.id, versaoId: p.versao.id, mudar: texto, gostei, audio: a }) : await mandarRecado({ pecaId: p.id, texto, audio: a });
      if (r.ok) fechar();
      else setErro(r.message);
      return r;
    });
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o) { if (sujo && !sair) setSair(true); else fechar(); } }}>
      <DialogContent title={mudar ? "O que precisa mudar?" : "Deixar um recado"} description={p.titulo}>
        <div className="flex flex-col gap-4">
          <div>
            <Label htmlFor="mudar" className="sr-only">{mudar ? "O que mudar" : "Recado"}</Label>
            <Textarea id="mudar" rows={4} maxLength={5000} autoFocus placeholder={mudar ? "Na segunda tela, troque a foto pela da usina nova" : "Escreva aqui"} value={texto} onChange={(e) => { setTexto(e.target.value); setErro(""); }} />
          </div>
          <Gravador valor={audio} mudar={(g) => { setAudio(g); setErro(""); }} ocupado={setOcupado} />
          {mudar && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="gostei">O que você gostou (opcional)</Label>
              <Textarea id="gostei" rows={2} maxLength={5000} value={gostei} onChange={(e) => setGostei(e.target.value)} />
            </div>
          )}
          {erro && <p role="alert" className="text-coral">{erro}</p>}
          {sair ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <p className="mr-auto font-semibold">Sair sem enviar?</p>
              <Button variant="subtle" onClick={fechar}>Sair</Button>
              <Button onClick={() => setSair(false)}>Continuar</Button>
            </div>
          ) : (
            <Button size="lg" disabled={pending || ocupado} onClick={enviar}>{pending ? "Enviando" : mudar ? "Enviar pedido" : "Enviar recado"}</Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Um agradecimento curto quando a fila zera pela mão da pessoa. */
function Festa() {
  const [ps] = useState(() =>
    Array.from({ length: 46 }, (_, i) => ({
      left: `${Math.random() * 100}%`,
      background: ["#ffc43a", "#15161a", "#ff5a36", "#3ecf8e", "#6a5cff"][i % 5],
      "--t": `${2 + Math.random() * 1.6}s`,
      "--d": `${Math.random() * 0.5}s`,
      "--x": `${Math.random() * 160 - 80}px`,
      "--r": `${Math.random() * 900 - 450}deg`,
    }))
  );
  return <div className="festa" aria-hidden>{ps.map((s, i) => <i key={i} style={s as React.CSSProperties} />)}</div>;
}
