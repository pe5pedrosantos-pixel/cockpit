import Link from "next/link";
import { ClientApprovals } from "@/components/client-approvals";
import { Hero } from "@/components/ui/hero";
import { ArtesError, artesPronto, getPainel } from "@/lib/artes/servico";
import { todayISO } from "@/lib/format";

export const dynamic = "force-dynamic";
// o aviso ao cliente sai depois da resposta, juntando as aprovações
export const maxDuration = 180;
export const metadata = { title: "Aprovações" };

export default async function AprovacoesPage() {
  const voltar = (
    <Link href="/entregas" className="self-start text-[15px] font-semibold text-ink-muted hover:text-ink">
      Voltar para Entregas
    </Link>
  );
  if (!(await artesPronto())) {
    return (
      <div className="page">
        <Hero eyebrow="Aprovações dos clientes" title="Área do cliente em preparação" />
        <p className="painel">Falta criar as tabelas dela no banco.</p>
        {voltar}
      </div>
    );
  }
  try {
    const painel = await getPainel();
    return (
      <div className="page">
        <ClientApprovals painel={painel} hoje={todayISO()} uploadEnabled={Boolean(process.env.BLOB_READ_WRITE_TOKEN)} />
        {voltar}
      </div>
    );
  } catch (e) {
    if (!(e instanceof ArtesError)) throw e;
    return (
      <div className="page">
        <Hero eyebrow="Aprovações dos clientes" title="Não deu para abrir agora" />
        <p className="painel" role="alert">{e.message}</p>
        {voltar}
      </div>
    );
  }
}
