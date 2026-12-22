import * as React from "react";
import { Num } from "@/components/motion/num";
import { cn } from "@/lib/utils";

/**
 * Painel claro sobre o fundo. Sem sombra nem contorno: a hierarquia vem
 * da cor, do tamanho e do espaço.
 */
export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("min-w-0 rounded-xl bg-paper", className)}
      {...props}
    />
  );
}

export function CardHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex flex-col gap-1 px-5 pb-1 pt-5", className)}
      {...props}
    />
  );
}

export function CardTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn(
        "titulo text-ink",
        className
      )}
      {...props}
    />
  );
}

export function CardContent({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-5 pb-5 pt-3", className)} {...props} />;
}

/**
 * Número em destaque com seu rótulo abaixo — o rótulo explica o número,
 * então vem depois dele.
 */
export function Stat({
  label,
  value,
  note,
  tone = "default",
  className,
}: {
  label: string;
  value: React.ReactNode;
  note?: React.ReactNode;
  tone?: "default" | "attention" | "money";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-xl px-4 py-4 md:px-5",
        tone === "attention" ? "bg-attention-bg" : "bg-paper",
        className
      )}
    >
      <p
        className={cn(
          "font-extrabold leading-none tracking-[-0.04em] tabular-nums",
          // um valor em texto não compete com um número: fica menor
          typeof value === "string" && !/\d/.test(value)
            ? "text-[17px] text-ink-muted"
            : "text-[clamp(21px,5.6vw,30px)]",
          tone === "attention" && "text-coral",
          tone === "money" && "text-money",
          tone === "default" && !(typeof value === "string" && !/\d/.test(value)) && "text-ink"
        )}
      >
        {typeof value === "number" ? <Num value={value} /> : value}
      </p>
      <p className="mt-1.5 text-[14px] text-ink-muted">{label}</p>
      {note && <p className="mt-0.5 text-[13px] text-ink-faint">{note}</p>}
    </div>
  );
}
