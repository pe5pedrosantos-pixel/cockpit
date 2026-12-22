import Link from "next/link";
import { ClientApprovals } from "@/components/client-approvals";
import { Hero } from "@/components/ui/hero";
import { ArtesError, getPainel, isArtesConfigured } from "@/lib/artes/client";
import { todayISO } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Aprovações" };

export default async function AprovacoesPage() {
  const voltar = (
    <Link href="/entregas" className="self-start text-[15px] font-semibold text-ink-muted hover:text-ink">
      Voltar para Entregas
    </Link>
  );
  if (!isArtesConfigured()) {
    return (
      <div className="page">
        <Hero eyebrow="Aprovações dos clientes" title="Falta conectar o PE5 Artes" />
        <p className="painel">
          No PE5 Artes, abra Chaves e gere uma. Depois, na Vercel, crie PE5_ARTES_URL com o endereço dele e
          PE5_ARTES_TOKEN com a chave, em Production, e faça o Redeploy.
        </p>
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
