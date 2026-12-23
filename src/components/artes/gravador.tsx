"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square, Trash2 } from "lucide-react";
import { MAX_AUDIO_BYTES, MAX_AUDIO_S, minutos } from "@/lib/artes/regras";

export interface Gravacao {
  blob: Blob;
  segundos: number;
}

const FORMATOS = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
const duracao = (url: string) =>
  new Promise<number>((ok) => {
    const a = new Audio();
    a.preload = "metadata";
    a.onloadedmetadata = () => ok(Number.isFinite(a.duration) ? a.duration : 0);
    a.onerror = () => ok(0);
    a.src = url;
  });

/** Grava pelo microfone. Sem microfone, aceita um arquivo de áudio. */
export function Gravador({ valor, mudar, ocupado }: { valor: Gravacao | null; mudar: (g: Gravacao | null) => void; ocupado: (sim: boolean) => void }) {
  const rec = useRef<MediaRecorder | null>(null);
  const [gravando, setGravando] = useState(false);
  const [s, setS] = useState(0);
  const [erro, setErro] = useState("");
  const [url, setUrl] = useState("");
  const arquivo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!valor) return setUrl("");
    const u = URL.createObjectURL(valor.blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [valor]);
  // saiu da janela no meio: desliga o microfone
  useEffect(() => () => {
    const r = rec.current;
    if (r) {
      r.onstop = null;
      r.stream.getTracks().forEach((t) => t.stop());
    }
  }, []);
  useEffect(() => {
    if (!gravando) return;
    const de = Date.now();
    const t = setInterval(() => {
      const x = (Date.now() - de) / 1000;
      setS(x);
      if (x >= MAX_AUDIO_S && rec.current?.state === "recording") rec.current.stop();
    }, 250);
    return () => clearInterval(t);
  }, [gravando]);

  async function comecar() {
    setErro("");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      const nome = e instanceof Error ? e.name : "";
      return setErro(nome === "NotAllowedError" ? "O microfone está bloqueado. Libere no cadeado ao lado do endereço, ou envie um áudio pronto." : "Não achei um microfone aqui. Você pode enviar um áudio pronto.");
    }
    const tipo = FORMATOS.find((f) => MediaRecorder.isTypeSupported(f));
    const r = new MediaRecorder(stream, { ...(tipo && { mimeType: tipo }), audioBitsPerSecond: 48_000 });
    const partes: Blob[] = [];
    const inicio = Date.now();
    r.ondataavailable = (e) => partes.push(e.data);
    r.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      rec.current = null;
      setGravando(false);
      ocupado(false);
      const segundos = Math.min(MAX_AUDIO_S, Math.round((Date.now() - inicio) / 1000));
      const blob = new Blob(partes, { type: (r.mimeType || "audio/webm").split(";")[0] });
      if (segundos < 1 || blob.size < 500) return setErro("A gravação ficou vazia. Tente de novo.");
      mudar({ blob, segundos });
    };
    rec.current = r;
    r.start(1000);
    setS(0);
    setGravando(true);
    ocupado(true);
  }

  async function pronto(f: File | undefined) {
    if (!f) return;
    setErro("");
    if (!f.type.startsWith("audio/")) return setErro("Escolha um arquivo de áudio.");
    if (f.size > MAX_AUDIO_BYTES) return setErro("O áudio passa de 15 MB.");
    const u = URL.createObjectURL(f);
    const d = await duracao(u);
    URL.revokeObjectURL(u);
    if (d > MAX_AUDIO_S + 5) return setErro("O áudio passa de 3 minutos.");
    mudar({ blob: f, segundos: Math.round(d) });
  }

  if (valor)
    return (
      <div className="grava">
        {url && <audio controls src={url} className="h-11 min-w-0 flex-1" aria-label="Seu áudio" />}
        <button type="button" className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-xl hover:bg-paper" aria-label="Apagar e gravar de novo" onClick={() => mudar(null)}><Trash2 className="h-5 w-5" /></button>
      </div>
    );
  return (
    <div>
      <div className="grava" data-on={gravando ? 1 : undefined}>
        <button type="button" className="bola" aria-label={gravando ? "Parar a gravação" : "Gravar áudio"} onClick={() => (gravando ? rec.current?.stop() : comecar())}>
          {gravando ? <Square className="h-5 w-5 fill-current" /> : <Mic className="h-6 w-6" />}
        </button>
        {gravando ? (
          <p className="font-bold tabular-nums" role="timer">{minutos(s)} <span className="font-medium text-ink-muted">de {minutos(MAX_AUDIO_S)}. Toque para parar.</span></p>
        ) : (
          <p className="leading-snug"><b>Gravar um áudio</b><span className="block text-[15px] text-ink-muted">Até 3 minutos. <button type="button" className="cursor-pointer py-1 underline" onClick={() => arquivo.current?.click()}>Enviar um pronto</button></span></p>
        )}
      </div>
      <input ref={arquivo} type="file" accept="audio/*" hidden onChange={(e) => pronto(e.target.files?.[0])} />
      {erro && <p role="alert" className="mt-2 text-[15px] text-coral">{erro}</p>}
    </div>
  );
}
