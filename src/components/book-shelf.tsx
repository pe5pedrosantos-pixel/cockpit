"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Num } from "@/components/motion/num";
import { money } from "@/lib/finance";
import { calmo } from "@/lib/motion";

const CORES = ["#FF5C39", "#FFC43A", "#F4F1EA", "#FF9CCB", "#74D2FF"];
const TORTO = [0, 7, -6, 4, -3];
const ALT = 13;

/**
 * Pilha de livros crescendo até a linha em que o investimento se paga.
 * O preço é só simulação: nada é gravado.
 */
export function BookShelf({
  sold,
  cash,
  price,
  feeRate,
  taxPct,
  shipping,
  forecast,
  children,
}: {
  sold: number;
  /** caixa do livro hoje (negativo = ainda falta) */
  cash: number;
  price: number;
  feeRate: number;
  taxPct: number;
  shipping: number;
  forecast: string | null;
  children?: React.ReactNode;
}) {
  const [p, setP] = useState(Math.round(price));
  const alterado = p !== Math.round(price);
  const preco = alterado ? p : price;
  const porLivro = preco - preco * feeRate - (preco * taxPct) / 100 - shipping;
  const faltam = cash >= 0 ? 0 : porLivro > 0 ? Math.ceil(-cash / porLivro) : null;
  const meta = faltam === null ? null : sold + faltam;
  // cada volume desenhado vale tantos livros quanto preciso para caber
  const teto = Math.max(sold, meta ?? sold, 1) * 1.05;
  const vale = [1, 2, 5, 10, 20, 50, 100, 200].find((v) => teto / v <= 23) ?? 500;
  const volumes = Math.floor(sold / vale);
  const est = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (calmo()) return;
    est.current?.querySelectorAll(".l").forEach((x, i) =>
      x.animate([{ transform: "translateY(-340px) rotate(-7deg)", opacity: 0 }, { transform: "none", opacity: 1 }], {
        duration: 560,
        delay: 260 + i * 45,
        easing: "cubic-bezier(.3,1.35,.5,1)",
        fill: "backwards",
      })
    );
  }, [volumes]);

  return (
    <div className="lv">
      <div>
        <p className="sob">O Poder das Conexões</p>
        <h1>
          <Num value={sold} /> {sold === 1 ? "livro vendido" : "livros vendidos"}
        </h1>
        <p className="det" role="status">
          {cash >= 0
            ? `Já se pagou: sobram ${money(cash)} no caixa.`
            : faltam === null
              ? "Nesse preço, cada livro não cobre taxa, imposto e frete."
              : `Faltam ${money(-cash)} para se pagar: ${faltam} ${faltam === 1 ? "livro" : "livros"} a ${money(preco)}.`}
          {!alterado && forecast ? ` ${forecast}` : ""}
        </p>
        {cash < 0 && (
          <div className="mt-6 max-w-[360px]">
            <label htmlFor="preco-sim">
              E se o preço fosse <b>{money(preco)}</b>?
            </label>
            <input id="preco-sim" type="range" min={20} max={149} step={1} value={p} onChange={(e) => setP(Number(e.target.value))} />
            {alterado && (
              <button type="button" className="cursor-pointer font-semibold underline underline-offset-4" onClick={() => setP(Math.round(price))}>
                Voltar ao preço atual
              </button>
            )}
          </div>
        )}
        {children && <div className="acoes mt-6">{children}</div>}
      </div>
      <div>
        <div className="estante" ref={est} aria-hidden>
          {Array.from({ length: volumes }, (_, i) => (
            <i key={i} className="l" style={{ "--k": CORES[i % 5], translate: `${TORTO[i % 5]}px` } as React.CSSProperties} />
          ))}
          {meta !== null && cash < 0 && (
            <div className="limite" style={{ bottom: Math.min(310, (meta / vale) * ALT) }}>
              Se paga em {meta}
            </div>
          )}
        </div>
        <p className="mt-2 text-center text-[14px] font-semibold opacity-85">
          {vale === 1 ? "Cada volume é 1 livro" : `Cada volume vale ${vale} livros`}
        </p>
      </div>
    </div>
  );
}
