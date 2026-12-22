import { cn } from "@/lib/utils";

/**
 * Barra de progresso: magnitude em uma cor só.
 * Quando a empresa tem cor própria, ela é usada como identidade; senão,
 * a cor da área. Cresce ao entrar na tela.
 */
export function Progress({
  value,
  className,
  color,
  label,
}: {
  value: number;
  className?: string;
  color?: string;
  label?: string;
}) {
  const v = Math.min(Math.max(value, 0), 100);
  return (
    <div
      className={cn("h-2.5 w-full overflow-hidden rounded-full bg-ink/[0.08]", className)}
      role="progressbar"
      aria-valuenow={v}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div
        className="cresce h-full rounded-full transition-[width] duration-700 ease-[cubic-bezier(.2,1.25,.35,1)]"
        style={{ width: `${v}%`, backgroundColor: color ?? "var(--c)" }}
      />
    </div>
  );
}
