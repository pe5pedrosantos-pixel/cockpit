"use client";

import { useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Alert } from "@/lib/alerts";
import { Button } from "@/components/ui/button";
import { calmo, MOLA } from "@/lib/motion";

/** Pilha com o que precisa de atenção: resolve na tela certa ou passa adiante. */
export function AlertStack({ alerts }: { alerts: Alert[] }) {
  const [volta, setVolta] = useState(0);
  const raiz = useRef<HTMLDivElement>(null);
  const saindo = useRef(false);
  const antigos = useRef<string[] | null>(null);
  const n = alerts.length;
  const ordem = alerts.map((_, i) => alerts[(i + volta) % n]);

  useLayoutEffect(() => {
    const t = antigos.current;
    antigos.current = null;
    if (!t || calmo()) return;
    raiz.current?.querySelectorAll<HTMLElement>(".aviso").forEach((x, i) => {
      if (t[i]) x.animate([{ transform: t[i] }, { transform: x.style.transform }], { duration: 560, easing: MOLA });
    });
  }, [volta]);

  if (!n) {
    return (
      <div className="pilha" aria-hidden>
        <svg viewBox="0 0 440 270" className="h-full w-full">
          <circle cx="220" cy="135" r="96" fill="#fff" />
          <path className="traca" pathLength={1} d="M172 138l34 34 62-70" fill="none" stroke="#15161A" strokeWidth={20} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    );
  }

  const passa = () => {
    const els = [...(raiz.current?.querySelectorAll<HTMLElement>(".aviso") ?? [])];
    if (saindo.current || !els[0]) return;
    const troca = () => {
      saindo.current = false;
      antigos.current = els.slice(1).map((x) => x.style.transform);
      setVolta((v) => (v + 1) % n);
    };
    if (calmo()) return troca();
    saindo.current = true;
    els[0]
      .animate([{ transform: "none" }, { transform: "translate(70%,-24%) rotate(16deg)", opacity: 0 }], {
        duration: 380,
        easing: "cubic-bezier(.5,0,.9,.4)",
      })
      .finished.then(troca, () => {
        saindo.current = false;
      });
  };

  return (
    <div className="pilha" ref={raiz}>
      {ordem.slice(0, 4).map((a, i) => (
        <article
          key={i}
          className="aviso"
          inert={i > 0}
          style={{
            zIndex: 9 - i,
            transform: `translateY(${i * 15}px) scale(${1 - i * 0.055})`,
            opacity: i > 2 ? 0 : 1,
          }}
        >
          <p>
            <small>
              {a.level === "critical" ? "Atrasado" : "Pede atenção"}
              {n > 1 && ` · ${((volta + i) % n) + 1} de ${n}`}
            </small>
            <b>{a.message}</b>
          </p>
          <div className="flex flex-wrap gap-2">
            {a.href && (
              <Button asChild>
                <Link href={a.href} prefetch={false}>
                  Resolver
                </Link>
              </Button>
            )}
            {n > 1 && (
              <Button variant="subtle" onClick={passa}>
                Ver o próximo
              </Button>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}
