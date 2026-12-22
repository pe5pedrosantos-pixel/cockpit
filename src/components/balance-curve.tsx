"use client";

import { useEffect, useRef, useState } from "react";
import { Num } from "@/components/motion/num";
import { curva } from "@/lib/curva";
import { money, monthShort } from "@/lib/finance";
import { anda } from "@/lib/motion";

/**
 * Quanto sobra em cada mês. Passar o dedo ou o mouse percorre os meses e o
 * número grande acompanha. Com `base`, desenha a curva de antes ao fundo.
 */
export function BalanceCurve({
  months,
  values,
  base,
  selected,
  title,
  tone = "hero",
}: {
  months: string[];
  values: number[];
  base?: number[];
  selected: string;
  title?: (month: string, value: number) => string;
  tone?: "hero" | "painel";
}) {
  const inicial = Math.max(0, months.indexOf(selected));
  const [i, setI] = useState(inicial);
  useEffect(() => setI(inicial), [inicial]);
  const svg = useRef<SVGSVGElement>(null);
  const linha = useRef<SVGPathElement>(null);
  const area = useRef<SVGPathElement>(null);
  const bolas = useRef<SVGGElement>(null);
  const antes = useRef<number[] | null>(null);
  const [W, setW] = useState(1000);
  const H = tone === "hero" ? 270 : 170;
  const L = 34;
  const T = 34;
  const B = 34;
  const tudo = [...values, ...(base ?? []), 0];
  const max = Math.max(...tudo);
  const min = Math.min(...tudo);
  const x = (k: number) => L + (k * (W - 2 * L)) / Math.max(months.length - 1, 1);
  const y = (v: number) => T + (1 - (v - min) / (max - min || 1)) * (H - T - B);

  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(280, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const chave = values.join(",");
  useEffect(() => {
    const de = antes.current?.length === values.length ? antes.current : values.map(() => min);
    return anda(antes.current ? 420 : 900, (p) => {
      const v = values.map((z, k) => de[k] + (z - de[k]) * p);
      antes.current = v;
      const d = curva(v.map((z, k) => [x(k), y(z)]));
      linha.current?.setAttribute("d", d);
      area.current?.setAttribute("d", `${d}L${x(v.length - 1)} ${H - B}L${x(0)} ${H - B}Z`);
      bolas.current?.querySelectorAll("circle").forEach((c, k) => c.setAttribute("cy", String(y(v[k]))));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, W, min, max]);

  const move = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    const k = Math.round(((e.clientX - r.left - L) / (r.width - 2 * L)) * (months.length - 1));
    setI(Math.max(0, Math.min(months.length - 1, k)));
  };
  const cor = tone === "hero" ? "#15161A" : "var(--grana)";
  const tinta = tone === "hero" ? "#15161A" : "var(--ink)";
  const v = values[i] ?? 0;

  return (
    <div>
      {title && (
        <div className="mb-1">
          <p className="sob">{title(months[i], v)}</p>
          <h1>
            {v < 0 && "−"}
            <Num value={Math.abs(v)} as="money" />
          </h1>
        </div>
      )}
      <svg
        ref={svg}
        className="ch"
        style={{ height: H }}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={months.map((m, k) => `${monthShort(m)}: ${money(values[k])}`).join(", ")}
        onPointerMove={move}
        onPointerDown={move}
        onPointerLeave={() => setI(inicial)}
      >
        {min < 0 && <line x1={L} x2={W - L} y1={y(0)} y2={y(0)} stroke={tinta} strokeOpacity=".4" strokeDasharray="4 6" />}
        <path ref={area} fill={cor} fillOpacity={tone === "hero" ? 0.13 : 0.16} />
        {base && <path d={curva(base.map((z, k) => [x(k), y(z)]))} fill="none" stroke={tinta} strokeOpacity=".3" strokeWidth={4} strokeLinecap="round" />}
        <path ref={linha} fill="none" stroke={cor} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
        <line x1={x(i)} x2={x(i)} y1={T - 12} y2={H - B} stroke={tinta} strokeOpacity=".35" strokeWidth={2} style={{ transition: "all .25s" }} />
        <g ref={bolas}>
          {months.map((m, k) => (
            <circle key={m} cx={x(k)} cy={y(min)} r={k === i ? 11 : 6} fill={k === i ? (tone === "hero" ? "#fff" : "var(--paper)") : cor} stroke={cor} strokeWidth={k === i ? 5 : 0} style={{ transition: "r .3s" }} />
          ))}
        </g>
        {months.map((m, k) => (
          <text key={m} x={x(k)} y={H - 6} textAnchor="middle" style={{ fill: tinta, fontWeight: k === i ? 800 : 600 }}>
            {W < 520 ? monthShort(m).slice(0, 3) : monthShort(m)}
          </text>
        ))}
      </svg>
    </div>
  );
}
