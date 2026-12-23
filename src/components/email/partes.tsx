import { STATUS_CAMPANHA } from "@/lib/email/tipos";
import { Badge } from "@/components/ui/badge";

export const quandoFoi = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export const porcento = (parte: number, todo: number) =>
  todo ? `${((parte / todo) * 100).toLocaleString("pt-BR", { maximumFractionDigits: parte / todo < 0.1 ? 1 : 0 })}%` : "0%";

export function StatusCampanha({ status }: { status: string }) {
  return (
    <Badge tone={status === "enviada" ? "success" : status === "parada" ? "danger" : status === "rascunho" || status === "cancelada" ? "default" : "primary"}>
      {STATUS_CAMPANHA[status] ?? status}
    </Badge>
  );
}

export function Vazio({ titulo, children, acao }: { titulo: string; children?: React.ReactNode; acao?: React.ReactNode }) {
  return (
    <div className="painel flex flex-col items-start gap-3">
      <h2 className="!mb-0">{titulo}</h2>
      {children && <p className="max-w-[60ch] text-ink-muted">{children}</p>}
      {acao}
    </div>
  );
}
