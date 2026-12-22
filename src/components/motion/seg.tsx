"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

const ATIVO = '[aria-current="page"],[aria-pressed="true"],[data-state="active"]';

/** Faz o marcador deslizar com mola até a opção ativa. */
export function useMarcador<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const mede = () => {
      const on = el.querySelector<HTMLElement>(ATIVO);
      const m = el.querySelector<HTMLElement>(":scope > .marcador");
      if (!m) return;
      m.style.width = on ? `${on.offsetWidth}px` : "0";
      if (on) m.style.transform = `translateX(${on.offsetLeft}px)`;
    };
    mede();
    const on = el.querySelector<HTMLElement>(ATIVO);
    if (on && el.scrollWidth > el.clientWidth) el.scrollLeft = on.offsetLeft - 24;
    const mo = new MutationObserver(mede);
    mo.observe(el, { subtree: true, attributes: true, childList: true, attributeFilter: ["aria-current", "aria-pressed", "data-state"] });
    const ro = new ResizeObserver(mede);
    ro.observe(el);
    document.fonts?.ready.then(mede);
    return () => {
      mo.disconnect();
      ro.disconnect();
    };
  }, []);
  return ref;
}

/** Grupo de opções (links com aria-current ou botões com aria-pressed). */
export function Seg({ children, className, label }: { children: React.ReactNode; className?: string; label: string }) {
  const ref = useMarcador<HTMLDivElement>();
  return (
    <div ref={ref} role="group" aria-label={label} className={cn("seg", className)}>
      <i className="marcador" aria-hidden />
      {children}
    </div>
  );
}
