"use client";

import { useEffect, useRef, useState } from "react";
import { calmo, entra } from "@/lib/motion";

export interface HubNode {
  key: string;
  name: string;
  /** o que esse sistema traz ou faz */
  what: string;
  detail: string;
  on: boolean;
  status: string;
}

const P_DESK = [[120, 70], [380, 40], [640, 70], [640, 360], [380, 390], [120, 360]];
const P_MOB = [[76, 50], [324, 50], [76, 215], [324, 215], [76, 380], [324, 380]];

/** Mapa do que está ligado ao cockpit; os pulsos mostram o que está vivo. */
export function IntegrationHub({ nodes, actions }: { nodes: HubNode[]; actions?: Record<string, React.ReactNode> }) {
  const [is, setIs] = useState(0);
  const [mob, setMob] = useState(false);
  const [vivo, setVivo] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const primeira = useRef(true);
  useEffect(() => {
    const m = matchMedia("(max-width: 820px)");
    const f = () => setMob(m.matches);
    f();
    setVivo(!calmo());
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  useEffect(() => {
    if (primeira.current) {
      primeira.current = false;
      return;
    }
    if (caixa.current) entra(caixa.current.children, 45);
  }, [is]);

  const P = mob ? P_MOB : P_DESK;
  const C = mob ? [200, 215] : [380, 215];
  const lc = mob ? 88 : 148;
  const ln = mob ? 142 : 172;
  const fio = (p: number[]) => `M${p[0]} ${p[1]}Q${(p[0] + C[0]) / 2} ${p[1]} ${C[0]} ${C[1]}`;
  const q = nodes[is];

  return (
    <div className="ig mt-5">
      <svg className="rede" viewBox={mob ? "0 0 400 430" : "0 0 760 430"} role="group" aria-label="Sistemas ligados ao cockpit">
        {nodes.map((n, i) => (
          <path key={n.key} d={fio(P[i])} fill="none" stroke="#15161A" strokeWidth={4} strokeLinecap="round" {...(n.on ? {} : { strokeOpacity: 0.35, strokeDasharray: "3 11" })} />
        ))}
        {vivo &&
          nodes.map((n, i) =>
            n.on ? (
              <circle key={`${n.key}-${mob}`} r={8} fill="#fff">
                <animateMotion dur={`${2.4 + i * 0.3}s`} begin={`${-i * 0.7}s`} repeatCount="indefinite" path={fio(P[i])} />
              </circle>
            ) : null
          )}
        <rect x={C[0] - lc / 2} y={C[1] - 44} width={lc} height={88} rx={26} fill="#15161A" />
        <text x={C[0]} y={C[1] + 7} textAnchor="middle" style={{ fill: "#fff", fontSize: mob ? 17 : 20 }}>
          Cockpit
        </text>
        {nodes.map((n, i) => (
          <g
            key={n.key}
            className="no"
            role="button"
            tabIndex={0}
            aria-pressed={i === is}
            aria-label={`${n.name}: ${n.status}`}
            onClick={() => setIs(i)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setIs(i);
              }
            }}
          >
            <rect x={P[i][0] - ln / 2} y={P[i][1] - 32} width={ln} height={64} rx={20} />
            <text x={P[i][0]} y={P[i][1] + 6} textAnchor="middle">
              {n.name}
            </text>
          </g>
        ))}
      </svg>
      <div className="caixa" ref={caixa}>
        <span className={`rounded-[10px] px-3 py-1.5 text-[15px] font-bold ${q.on ? "bg-[#D9F7EB]" : "bg-[#FFE0D8]"}`}>{q.status}</span>
        <h2 className="text-[26px] font-extrabold leading-[1.1] tracking-[-0.03em]">{q.name}</h2>
        <p>{q.what}</p>
        <p className="text-[#5C5D64]">{q.detail}</p>
        {actions?.[q.key] && <div className="mt-auto pt-2">{actions[q.key]}</div>}
      </div>
    </div>
  );
}
