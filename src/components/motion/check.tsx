"use client";

import { cn } from "@/lib/utils";

/** Caixa de concluir com o visto que se desenha. */
export function Check({ on, className, ...props }: { on: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={cn("ck", className)} data-on={on ? "1" : undefined} aria-pressed={on} {...props}>
      <svg viewBox="0 0 20 20" aria-hidden>
        <path d="M4 10.5l4 4 8-9" />
      </svg>
    </button>
  );
}
