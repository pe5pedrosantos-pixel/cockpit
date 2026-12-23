"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, FileText, Maximize2, X } from "lucide-react";
import type { Midia } from "@/lib/artes/regras";

const PROP = (f: string) => (/9:16|reels|stor/i.test(f) ? "9 / 16" : /1080 × 1080|1:1|quadrad/i.test(f) ? "1 / 1" : "4 / 5");

/** As telas da arte. Passa com o dedo, com as setas ou pelo teclado. */
export function Galeria({ midias, titulo, formato, amplia = true, inicio = 0 }: { midias: Midia[]; titulo: string; formato: string; amplia?: boolean; inicio?: number }) {
  const fita = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(inicio);
  const [cheia, setCheia] = useState(false);
  const n = midias.length;
  const vai = (k: number) => fita.current?.scrollTo({ left: k * fita.current.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });

  useEffect(() => {
    if (inicio && fita.current) fita.current.scrollLeft = inicio * fita.current.clientWidth;
  }, [inicio]);

  if (n === 0) return <div className="gal grid aspect-[4/5] place-items-center p-6 text-center font-semibold">A arte não abriu. Avise a equipe.</div>;
  return (
    <div
      className="gal"
      style={{ "--prop": PROP(formato) } as React.CSSProperties}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") vai(Math.max(0, i - 1));
        if (e.key === "ArrowRight") vai(Math.min(n - 1, i + 1));
      }}
    >
      <div ref={fita} className="fita" tabIndex={n > 1 ? 0 : undefined} role="group" aria-label={`${titulo}, ${n} ${n === 1 ? "tela" : "telas"}`} onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}>
        {midias.map((m, k) =>
          m.tipo === "video" ? (
            <video key={k} src={m.url} controls playsInline preload="metadata" />
          ) : m.tipo === "imagem" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={k} src={m.url} alt={`${titulo}, tela ${k + 1} de ${n}`} loading={k === 0 ? "eager" : "lazy"} />
          ) : (
            <a key={k} href={m.url} target="_blank" rel="noreferrer" className="grid aspect-[4/5] place-items-center p-6 text-center font-bold">
              <span><FileText className="mx-auto mb-3 h-10 w-10" />Abrir {m.nome ?? "o arquivo"}</span>
            </a>
          )
        )}
      </div>
      {(n > 1 || (amplia && midias[i]?.tipo === "imagem")) && (
        <div className="barra">
          {n > 1 && (
            <>
              <button type="button" aria-label="Tela anterior" disabled={i === 0} onClick={() => vai(i - 1)}><ChevronLeft /></button>
              <span aria-live="polite">{i + 1} de {n}</span>
              <button type="button" aria-label="Próxima tela" disabled={i === n - 1} onClick={() => vai(i + 1)}><ChevronRight /></button>
            </>
          )}
          {amplia && midias[i]?.tipo === "imagem" && (
            <button type="button" className="amplia" aria-label="Ver em tela cheia" onClick={() => setCheia(true)}><Maximize2 className="h-5 w-5" /></button>
          )}
        </div>
      )}
      {cheia && <Cheia fechar={() => setCheia(false)}><Galeria midias={midias} titulo={titulo} formato={formato} amplia={false} inicio={i} /></Cheia>}
    </div>
  );
}

function Cheia({ fechar, children }: { fechar: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} className="tela m-0 h-dvh max-h-none w-screen max-w-none" aria-label="Arte em tela cheia" onClose={fechar}>
      {children}
      <button type="button" className="absolute right-4 top-4 grid h-12 w-12 cursor-pointer place-items-center rounded-2xl bg-white text-[#15161a]" aria-label="Fechar" onClick={() => ref.current?.close()}><X /></button>
    </dialog>
  );
}
