"use client";

import { useOptimistic, useTransition } from "react";
import { setCompanyColor } from "@/lib/actions/registry";
import { Badge } from "@/components/ui/badge";
import { CompanyFormDialog, type CompanyFormData } from "@/components/company-form";
import { cn } from "@/lib/utils";

const CORES = ["#FF5C39", "#3350FF", "#FFC43A", "#FF9CCB", "#25C287", "#B197FF", "#74D2FF", "#8E1D42"];

/** Tinta que lê bem sobre a cor escolhida. */
function tinta(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? "#15161A" : "#FFFFFF";
}

/** Empresa com a cor dela em destaque; a cor muda num toque. */
export function CompanyCard({ company: c }: { company: CompanyFormData & { id: number; name: string; color: string } }) {
  const [, start] = useTransition();
  const [cor, setCor] = useOptimistic(c.color);
  const paleta = CORES.some((x) => x.toLowerCase() === cor.toLowerCase()) ? CORES : [cor, ...CORES];
  return (
    <section className={cn("painel flex flex-col gap-3.5", !c.isActive && "opacity-65")}>
      <div
        className="flex h-[78px] items-end justify-between gap-2 rounded-[16px] px-4 py-3 text-[22px] font-extrabold tracking-[-0.03em] transition-colors duration-500"
        style={{ backgroundColor: cor, color: tinta(cor) }}
      >
        <span className="truncate">{c.name}</span>
      </div>
      {c.description && <p className="text-[15px] text-ink-muted">{c.description}</p>}
      <div className="flex flex-wrap gap-1.5">
        {paleta.map((x) => {
          const on = x.toLowerCase() === cor.toLowerCase();
          return (
            <button
              key={x}
              type="button"
              aria-pressed={on}
              aria-label={`Usar a cor ${x} em ${c.name}`}
              onClick={() =>
                start(async () => {
                  setCor(x);
                  await setCompanyColor(c.id, x);
                })
              }
              className={cn(
                "h-8 w-8 cursor-pointer transition-[border-radius,transform] duration-300 ease-[cubic-bezier(.2,1.25,.35,1)] hover:scale-110",
                on ? "rounded-full ring-2 ring-ink ring-offset-2 ring-offset-paper" : "rounded-[11px]"
              )}
              style={{ backgroundColor: x }}
            />
          );
        })}
      </div>
      <div className="mt-auto flex items-center gap-2">
        {c.hasDeliverables && <Badge tone="primary">Com entregas</Badge>}
        <Badge tone={c.isActive ? "success" : "default"}>{c.isActive ? "Ativa" : "Inativa"}</Badge>
        <span className="ml-auto">
          <CompanyFormDialog initial={c} />
        </span>
      </div>
    </section>
  );
}
