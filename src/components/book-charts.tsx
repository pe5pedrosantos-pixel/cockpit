/**
 * Gráficos da aba Livro, em SVG puro (sem biblioteca).
 * Cores na ordem fixa da paleta categórica; textos sempre nas tintas do sistema.
 * Cada marca tem <title> para mostrar o valor ao passar o mouse.
 */
import { money } from "@/lib/finance";

export const SERIES = ["#d6336c", "#ff8a5b", "#25c287", "#ffc43a", "#74a9ff"] as const;
const GRID = "var(--border)";
const AXIS = "var(--ink-faint)";

const day = (iso: string) => Date.parse(iso + "T00:00:00Z") / 86_400_000;
const dm = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
const dmy = (iso: string) => iso.split("-").reverse().join("/");
const short = (v: number) =>
  v >= 1000 ? `R$ ${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : `R$ ${Math.round(v)}`;

function niceStep(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}
/** Escala com 4 divisões redondas: devolve o topo e o passo. */
function niceScale(max: number, divisions = 4) {
  const step = niceStep(Math.max(max, 1) / divisions);
  return { top: Math.ceil(Math.max(max, 1) / step) * step, step };
}

/** Caixa recuperado dia a dia, linha do investimento e projeção até o ponto de equilíbrio. */
export function BreakevenChart({
  series,
  target,
  endDate,
}: {
  series: { date: string; value: number }[];
  target: number;
  endDate: string | null;
}) {
  if (series.length === 0) return null;
  const W = 720, H = 250, L = 74, R = 18, T = 22, B = 30;
  const first = series[0], last = series[series.length - 1];
  const end = endDate && day(endDate) > day(last.date) ? endDate : last.date;
  const x0 = day(first.date), x1 = Math.max(day(end), x0 + 1);
  const { top: yMax, step } = niceScale(Math.max(target, last.value) * 1.05);
  const sx = (d: string) => L + ((day(d) - x0) / (x1 - x0)) * (W - L - R);
  const sy = (v: number) => T + (1 - v / yMax) * (H - T - B);
  const line = series.map((p, i) => `${i ? "L" : "M"}${sx(p.date).toFixed(1)},${sy(p.value).toFixed(1)}`).join("");
  const area = `${line}L${sx(last.date).toFixed(1)},${sy(0)}L${sx(first.date).toFixed(1)},${sy(0)}Z`;
  const ticks = Array.from({ length: Math.round(yMax / step) + 1 }, (_, i) => i * step);
  const projecting = end !== last.date && target > last.value;
  const xLabels = Array.from(new Set([first.date, last.date, end]));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img"
      aria-label={`Caixa recuperado: ${money(last.value)} de ${money(target)}`}>
      <defs>
        <linearGradient id="be-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={SERIES[0]} stopOpacity="0.22" />
          <stop offset="1" stopColor={SERIES[0]} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={sy(t)} y2={sy(t)} stroke={GRID} />
          <text x={L - 8} y={sy(t) + 4} textAnchor="end" fontSize="11" fill={AXIS}>{short(t)}</text>
        </g>
      ))}
      {xLabels.map((d, i) => (
        <text key={d} x={sx(d)} y={H - 8} fontSize="11" fill={AXIS}
          textAnchor={i === 0 ? "start" : i === xLabels.length - 1 ? "end" : "middle"}>
          {d === last.date && d !== first.date ? `hoje ${dm(d)}` : d === end && d !== first.date ? `se paga ~${dm(d)}` : dm(d)}
        </text>
      ))}
      <line x1={L} x2={W - R} y1={sy(target)} y2={sy(target)} stroke="var(--ink)" strokeWidth="1.5" strokeDasharray="5 4" />
      <text x={W - R} y={sy(target) - 7} textAnchor="end" fontSize="12" fontWeight="600" fill="var(--ink)">
        Investimento {money(target)}
      </text>
      <path d={area} fill="url(#be-fill)" />
      <path d={line} className="traca" pathLength={1} fill="none" stroke={SERIES[0]} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {projecting && (
        <>
          <line x1={sx(last.date)} y1={sy(last.value)} x2={sx(end)} y2={sy(target)}
            stroke={SERIES[0]} strokeWidth="2" strokeDasharray="2 5" strokeLinecap="round" />
          <circle cx={sx(end)} cy={sy(target)} r="5.5" fill="var(--paper)" stroke={SERIES[0]} strokeWidth="2.5">
            <title>{`Projeção: se paga por volta de ${dmy(end)}`}</title>
          </circle>
        </>
      )}
      <circle cx={sx(last.date)} cy={sy(last.value)} r="5" fill={SERIES[0]} stroke="var(--paper)" strokeWidth="2" />
      <text x={sx(last.date) + (projecting ? 10 : -10)} y={sy(last.value) + (projecting ? 18 : -10)}
        textAnchor={projecting ? "start" : "end"} fontSize="12" fontWeight="600" fill="var(--ink)">
        {money(last.value)}
      </text>
      {series.map((p) => (
        <circle key={p.date} cx={sx(p.date)} cy={sy(p.value)} r="9" fill="transparent">
          <title>{`${dmy(p.date)}: ${money(p.value)} recuperados`}</title>
        </circle>
      ))}
    </svg>
  );
}

/** Livros vendidos por dia. */
export function DailyBars({ data }: { data: { date: string; units: number }[] }) {
  if (data.length === 0) return null;
  const W = 400, H = 170, L = 24, R = 4, T = 20, B = 24;
  const max = Math.max(...data.map((d) => d.units), 1);
  const { top: yMax, step } = niceScale(max, 2);
  const slot = (W - L - R) / data.length;
  const bw = Math.max(4, Math.min(28, slot - 4));
  const sy = (v: number) => T + (1 - v / yMax) * (H - T - B);
  const peak = data.reduce((a, b) => (b.units > a.units ? b : a), data[0]);
  const every = Math.ceil(data.length / 6);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Livros vendidos por dia">
      {Array.from({ length: Math.round(yMax / step) + 1 }, (_, i) => i * step).map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={sy(t)} y2={sy(t)} stroke={GRID} />
          <text x={L - 6} y={sy(t) + 4} textAnchor="end" fontSize="11" fill={AXIS}>{t}</text>
        </g>
      ))}
      {data.map((d, i) => {
        const x = L + i * slot + (slot - bw) / 2;
        const y = sy(d.units), h = sy(0) - y, r = Math.min(4, h);
        return (
          <g key={d.date}>
            {d.units > 0 && (
              <path className="sobe" style={{ animationDelay: `${350 + i * 30}ms` }} fill={SERIES[0]}
                d={`M${x},${sy(0)}V${y + r}Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}V${sy(0)}Z`} />
            )}
            <rect x={L + i * slot} y={T} width={slot} height={H - T - B} fill="transparent">
              <title>{`${dmy(d.date)}: ${d.units} ${d.units === 1 ? "livro" : "livros"}`}</title>
            </rect>
            {i % every === 0 && (
              <text x={x + bw / 2} y={H - 8} textAnchor="middle" fontSize="11" fill={AXIS}>{dm(d.date)}</text>
            )}
            {d === peak && d.units > 0 && (
              <text x={x + bw / 2} y={y - 6} textAnchor="middle" fontSize="11.5" fontWeight="600" fill="var(--ink)">{d.units}</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** Barra única dividida em partes, com legenda e valores abaixo. */
export function SplitBar({
  parts,
  total,
  format = money,
  restLabel,
}: {
  parts: { label: string; value: number; color?: string }[];
  total?: number;
  format?: (v: number) => string;
  restLabel?: string;
}) {
  const sum = parts.reduce((s, p) => s + Math.max(p.value, 0), 0);
  const base = Math.max(total ?? sum, sum, 0.0001);
  const rest = total !== undefined ? Math.max(total - sum, 0) : 0;
  const shown = parts.filter((p) => p.value > 0).map((p, i) => ({ ...p, color: p.color ?? SERIES[i % SERIES.length] }));
  const all = rest > 0 && restLabel ? [...shown, { label: restLabel, value: rest, color: "var(--border-strong)" }] : shown;
  return (
    <div className="flex flex-col gap-3">
      <div className="cresce flex h-8 w-full gap-[2px] overflow-hidden rounded-xl">
        {all.map((p) => (
          <div key={p.label} className="h-full first:rounded-l-md last:rounded-r-md" title={`${p.label}: ${format(p.value)}`}
            style={{ width: `${(p.value / base) * 100}%`, backgroundColor: p.color }} />
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[14px]">
        {all.map((p) => (
          <li key={p.label} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: p.color }} />
            <span className="text-ink-muted">{p.label}</span>
            <span className="ml-auto tabular-nums font-medium text-ink">{format(p.value)}</span>
            <span className="w-10 text-right tabular-nums text-ink-faint">{Math.round((p.value / base) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Lista de barras horizontais (ranking). */
export function BarList({ rows, unit = "" }: { rows: { label: string; value: number }[]; unit?: string }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="flex flex-col gap-2">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(0,7.5rem)_1fr_2.5rem] items-center gap-2.5 text-[14px]"
          title={`${r.label}: ${r.value}${unit}`}>
          <span className="truncate text-ink-muted">{r.label}</span>
          <span className="h-2.5 rounded-full bg-ink/[0.04]">
            <span className="cresce block h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, backgroundColor: SERIES[0] }} />
          </span>
          <span className="text-right tabular-nums font-medium text-ink">{r.value}{unit}</span>
        </li>
      ))}
    </ul>
  );
}
