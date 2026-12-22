"use client";

import { useLayoutEffect, useRef } from "react";

export interface Bubble {
  id: number;
  name: string;
  status: string;
  /** tamanho relativo: valor em jogo ou número de negócios */
  weight: number;
}

/** Encosta os círculos em espiral, do maior para o menor. */
function encaixa(list: Bubble[], W: number, H: number) {
  const max = Math.max(...list.map((b) => b.weight), 1);
  const base = [...list]
    .map((b) => ({ id: b.id, r: 36 + Math.sqrt(b.weight / max) * 42 }))
    .sort((a, b) => b.r - a.r);
  let k = 1;
  for (let z = 0; z < 16; z++, k *= 0.9) {
    const f: { id: number; x: number; y: number; r: number }[] = [];
    const ok = base.every((q) => {
      const r = q.r * k;
      for (let a = 0; a < 1100; a++) {
        const d = Math.sqrt(a) * 9;
        const x = Math.cos(a * 0.7) * d * 1.25;
        const y = Math.sin(a * 0.7) * d * 0.8;
        if (Math.abs(x) + r > W / 2 || Math.abs(y) + r > H / 2) continue;
        if (f.every((o) => Math.hypot(o.x - x, o.y - y) > o.r + r + 5)) {
          f.push({ id: q.id, x, y, r });
          return true;
        }
      }
      return false;
    });
    if (ok) return f;
  }
  return [];
}

export function ClientBubbles({
  bubbles,
  visible,
  onOpen,
}: {
  bubbles: Bubble[];
  visible: Set<number>;
  onOpen: (id: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const B = ref.current;
    if (!B) return;
    const monta = () => {
      const pos = encaixa(
        // tela estreita: só os maiores, para os nomes continuarem legíveis
        bubbles.filter((b) => visible.has(b.id)).slice(0, B.clientWidth < 480 ? 9 : undefined),
        B.clientWidth, B.clientHeight);
      const por = new Map(pos.map((p) => [p.id, p]));
      B.querySelectorAll<HTMLButtonElement>("button").forEach((b) => {
        const p = por.get(Number(b.dataset.b));
        const d = p ? p.r * 2 : 60;
        const maior = Math.max(...(b.textContent ?? "").split(/\s+/).map((w) => w.length), 1);
        b.tabIndex = p ? 0 : -1;
        b.style.opacity = p ? "1" : "0";
        b.style.pointerEvents = p ? "" : "none";
        b.style.width = b.style.height = `${d}px`;
        b.style.fontSize = `${Math.max(9.5, Math.min(17, d / 6.6, (d * 0.84) / (maior * 0.58)))}px`;
        b.style.margin = `${-d / 2}px 0 0 ${-d / 2}px`;
        b.style.transform = p ? `translate(${p.x}px,${p.y}px)` : "scale(0)";
      });
    };
    // dois quadros: a primeira pintura fica no centro e a mola espalha
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(monta);
    });
    const ro = new ResizeObserver(monta);
    ro.observe(B);
    return () => {
      cancelAnimationFrame(id);
      ro.disconnect();
    };
  }, [bubbles, visible]);

  return (
    <div className="bol" ref={ref}>
      {bubbles.map((b) => (
        <button key={b.id} type="button" data-b={b.id} data-s={b.status} style={{ transform: "scale(0)" }} onClick={() => onOpen(b.id)} title={b.name}>
          <span className="line-clamp-3 px-1">{b.name}</span>
        </button>
      ))}
    </div>
  );
}
