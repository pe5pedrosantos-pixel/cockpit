"use client";

import { useState } from "react";
import { tintaSobre } from "@/lib/artes/regras";

/** Paleta: um toque copia o código da cor. */
export function Cores({ cores }: { cores: { hex: string; nome: string; uso: string }[] }) {
  const [copiada, setCopiada] = useState("");
  return (
    <section className="cores" aria-label="Cores">
      {cores.map((c, i) => (
        <button
          key={i}
          type="button"
          className="cor"
          style={{ background: c.hex, color: tintaSobre(c.hex) }}
          aria-label={`${c.nome}, copiar ${c.hex}`}
          onClick={() => navigator.clipboard?.writeText(c.hex).then(() => setCopiada(c.hex), () => {})}
        >
          <span className="text-[14px] font-medium leading-snug">{c.uso}</span>
          <span><b className="block">{c.nome}</b><span className="tabular-nums" role="status">{copiada === c.hex ? "Copiada" : c.hex.toUpperCase()}</span></span>
        </button>
      ))}
    </section>
  );
}
