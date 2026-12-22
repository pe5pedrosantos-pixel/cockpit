"use client";

import { BalanceCurve } from "@/components/balance-curve";
import { monthLabel } from "@/lib/format";

/** Quanto sobra, mês a mês, com o número grande seguindo o dedo. */
export function FinanceHero({ months, values, selected }: { months: string[]; values: number[]; selected: string }) {
  return (
    <BalanceCurve
      months={months}
      values={values}
      selected={selected}
      title={(m, v) => `${v < 0 ? "Quanto falta em" : "Quanto sobra em"} ${monthLabel(m).toLowerCase().replace("/", " de ")}`}
    />
  );
}
