import { cn } from "@/lib/utils";

/**
 * Bloco principal da tela, na cor da área. É nele que a onda de cor pousa
 * quando a tela troca (data-hero).
 */
export function Hero({
  eyebrow,
  title,
  detail,
  actions,
  children,
  className,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  detail?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <section data-hero className={cn("hero", className)}>
      <div className="lin">
        <div className="min-w-0">
          {eyebrow && <p className="sob">{eyebrow}</p>}
          <h1>{title}</h1>
          {detail && <p className="det">{detail}</p>}
        </div>
        {actions && <div className="acoes">{actions}</div>}
      </div>
      {children}
    </section>
  );
}
