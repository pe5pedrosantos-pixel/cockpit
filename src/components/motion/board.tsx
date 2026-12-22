"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { arrasta, pousa } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * Quadro com colunas de arrastar. Cartões levam data-id; colunas, data-col.
 * O cartão pousa na coluna nova a partir de onde foi solto.
 */
export function Board({
  n,
  minCol,
  onMove,
  children,
  className,
}: {
  n: number;
  /** largura mínima da coluna, em px */
  minCol?: number;
  onMove?: (id: number, col: string) => void;
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const mover = useRef(onMove);
  const chegada = useRef<{ id: string; de: DOMRect } | null>(null);
  useEffect(() => {
    mover.current = onMove;
  });

  useEffect(() => {
    const el = ref.current;
    if (!el || !mover.current) return;
    return arrasta(el, "[data-id]", "[data-col]", (c, a, de) => {
      if (c.closest("[data-col]") === a) return;
      chegada.current = { id: c.dataset.id!, de };
      mover.current?.(Number(c.dataset.id), a.dataset.col!);
    });
  }, []);

  // roda a cada pintura: só age quando há um cartão a caminho e ele mudou de lugar
  useLayoutEffect(() => {
    const c = chegada.current;
    if (!c) return;
    chegada.current = null;
    pousa(ref.current?.querySelector(`[data-id="${c.id}"]`), c.de);
  });

  return (
    <div
      ref={ref}
      className={cn("quad", className)}
      style={{ "--n": n, ...(minCol ? { "--lc": `${minCol}px` } : {}) } as React.CSSProperties}
    >
      {children}
    </div>
  );
}

export function Column({ id, title, count, note, children }: { id: string; title: string; count: React.ReactNode; note?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="coluna" data-col={id} aria-label={title}>
      <header>
        <h2>{title}</h2>
        <span>{count}</span>
      </header>
      {note && <p className="-mt-1.5 px-1.5 text-[14px] text-ink-muted">{note}</p>}
      <div className="rolavel">{children}</div>
    </section>
  );
}
