"use client";

import { useMemo, useState } from "react";
import { Seg } from "@/components/motion/seg";
import { montarEmail, type MarcaVisual } from "@/lib/email/render";
import type { Bloco } from "@/lib/email/tipos";

const EXEMPLO = { name: "Ana Souza", organization: "Empresa da Ana", city: "Curitiba" };

/** O e-mail como a pessoa vai ver. O quadro é isolado: nada dele roda no cockpit. */
export function Previa({ marca, conteudo }: { marca: MarcaVisual; conteudo: { subject: string; preheader: string; blocks: Bloco[] } }) {
  const [celular, setCelular] = useState(false);
  const e = useMemo(() => montarEmail({ marca, ...conteudo, para: EXEMPLO, linkSair: "https://cockpit.pe5antos.com/sair/teste" }), [marca, conteudo]);
  return (
    <section className="painel flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="titulo !mb-0">Prévia</h2>
        <Seg label="Tamanho da prévia">
          <button type="button" aria-pressed={!celular} onClick={() => setCelular(false)}>Computador</button>
          <button type="button" aria-pressed={celular} onClick={() => setCelular(true)}>Celular</button>
        </Seg>
      </div>
      <div className="rounded-2xl bg-soft px-4 py-3">
        <p className="truncate font-bold">{e.subject || "Sem assunto"}</p>
        <p className="truncate text-[14.5px] text-ink-muted">{conteudo.preheader || "Sem prévia"}</p>
      </div>
      <iframe title="Prévia do e-mail" sandbox="" srcDoc={e.html} className="mx-auto h-[640px] w-full rounded-2xl border border-border bg-[#f4f4f1] transition-[max-width] duration-300" style={{ maxWidth: celular ? 390 : 720 }} />
    </section>
  );
}
