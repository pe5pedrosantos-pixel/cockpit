import Link from "next/link";
import { redirect } from "next/navigation";
import { ClientNotices } from "@/components/client-notices";
import { Hero } from "@/components/ui/hero";
import { getAvisos } from "@/lib/artes/avisos";
import { ArtesError, artesPronto } from "@/lib/artes/servico";
import { isAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Avisos e acessos dos clientes" };

export default async function AvisosPage() {
  if (!(await artesPronto())) redirect("/entregas/aprovacoes");
  const voltar = (
    <Link href="/entregas/aprovacoes" className="self-start text-[15px] font-semibold text-ink-muted hover:text-ink">
      Voltar para as aprovações
    </Link>
  );
  try {
    const [dados, admin] = await Promise.all([getAvisos(), isAdmin()]);
    return (
      <div className="page">
        <ClientNotices dados={dados} isAdmin={admin} />
        {voltar}
      </div>
    );
  } catch (e) {
    if (!(e instanceof ArtesError)) throw e;
    return (
      <div className="page">
        <Hero eyebrow="Avisos e acessos dos clientes" title="Não deu para abrir agora" />
        <p className="painel" role="alert">{e.message}</p>
        {voltar}
      </div>
    );
  }
}
