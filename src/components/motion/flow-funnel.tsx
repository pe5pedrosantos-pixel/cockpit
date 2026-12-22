"use client";

import { useEffect, useMemo, useRef } from "react";
import { Num } from "@/components/motion/num";
import { anda } from "@/lib/motion";

/**
 * O funil como um rio: a largura em cada ponto é quanto ainda está vivo a
 * partir dali. Quando um negócio anda, o rio muda de forma.
 */
export function FlowFunnel({ stages }: { stages: { label: string; count: number; value: number }[] }) {
  const g = useRef<SVGSVGElement>(null);
  const alturas = useRef<number[]>([]);
  const n = stages.length;
  // com valores lançados, o rio mede dinheiro; sem eles, mede quantidade
  const porValor = stages.filter((s) => s.value > 0).length > 1;
  const chave = stages.map((s) => (porValor ? s.value : s.count)).join(",");
  const alvo = useMemo(() => {
    const v = chave.split(",").map(Number);
    const vivo = v.map((_, i) => v.slice(i).reduce((a, b) => a + b, 0));
    const M = Math.max(...vivo, 1);
    return vivo.map((x) => (x > 0 ? 9 + (x / M) * 62 : 3));
  }, [chave]);

  useEffect(() => {
    const de = alturas.current.length === alvo.length ? alturas.current : alvo.map(() => 2);
    return anda(900, (p) => {
      const h = alvo.map((v, i) => de[i] + (v - de[i]) * p);
      alturas.current = h;
      const q = g.current?.querySelectorAll("path");
      q?.[0]?.setAttribute("d", forma(h, 1));
      q?.[1]?.setAttribute("d", forma(h, 0.6));
    });
  }, [alvo]);

  return (
    <>
      <svg ref={g} className="fl" viewBox="0 0 1000 150" preserveAspectRatio="none" aria-hidden>
        <path fill="#fff" fillOpacity=".2" />
        <path fill="#fff" fillOpacity=".34" />
      </svg>
      <div className="fx" style={{ "--n": n } as React.CSSProperties}>
        {stages.map((s) => (
          <div key={s.label}>
            <b>
              <Num value={s.count} />
            </b>
            <span className="rot">{s.label}</span>
            {porValor && (
              <small>{s.value > 0 ? <>R$ <Num value={s.value} as="mil" /></> : ""}</small>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

function forma(h: number[], k: number) {
  const n = h.length;
  if (!n) return "";
  const w = 1000 / n;
  const c = 75;
  const m = [...h, h[n - 1] * 0.6];
  let a = `M0 ${c - m[0] * k}`;
  let b = "";
  for (let i = 0; i < n; i++) {
    const x = i * w;
    a += `C${x + w * 0.6} ${c - m[i] * k} ${x + w * 0.5} ${c - m[i + 1] * k} ${x + w} ${c - m[i + 1] * k}`;
    b = `C${x + w * 0.5} ${c + m[i + 1] * k} ${x + w * 0.6} ${c + m[i] * k} ${x} ${c + m[i] * k}` + b;
  }
  return `${a}L1000 ${c + m[n] * k}${b}Z`;
}
