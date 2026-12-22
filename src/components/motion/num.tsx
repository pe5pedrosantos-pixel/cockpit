"use client";

import { useLayoutEffect, useRef } from "react";
import { brl } from "@/lib/format";
import { money } from "@/lib/finance";
import { anda } from "@/lib/motion";

const FMT = {
  int: (v: number) => Math.round(v).toLocaleString("pt-BR"),
  brl: (v: number) => brl(Math.round(v)),
  money: (v: number) => money(v),
  pct: (v: number) => `${Math.round(v)}%`,
  mil: (v: number) =>
    Math.abs(v) >= 1000
      ? `${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`
      : Math.round(v).toLocaleString("pt-BR"),
};

/** Número que corre do valor anterior até o novo. */
export function Num({ value, as = "int", className }: { value: number; as?: keyof typeof FMT; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const antes = useRef(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const de = antes.current;
    const pinta = (p: number) => {
      const v = p === 1 ? value : Math.round(de + (value - de) * p);
      antes.current = v;
      el.textContent = FMT[as](v);
    };
    if (de === value) return pinta(1);
    pinta(0);
    return anda(850, pinta);
  }, [value, as]);
  return (
    <span ref={ref} className={className}>
      {FMT[as](value)}
    </span>
  );
}
