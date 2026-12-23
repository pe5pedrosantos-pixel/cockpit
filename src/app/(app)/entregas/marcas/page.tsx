import Link from "next/link";
import { redirect } from "next/navigation";
import { ClientBrands } from "@/components/client-brands";
import { artesPronto, getMarcas } from "@/lib/artes/servico";

export const dynamic = "force-dynamic";
export const metadata = { title: "Marcas e arquivos" };

export default async function MarcasPage({ searchParams }: { searchParams: Promise<{ cliente?: string }> }) {
  if (!(await artesPronto())) redirect("/entregas/aprovacoes");
  const dados = await getMarcas((await searchParams).cliente);
  if (!dados) redirect("/entregas/aprovacoes");
  return (
    <div className="page">
      <ClientBrands key={dados.atual.id} dados={dados} uploadEnabled={Boolean(process.env.BLOB_READ_WRITE_TOKEN)} />
      <Link href="/entregas/aprovacoes" className="self-start text-[15px] font-semibold text-ink-muted hover:text-ink">Voltar para as aprovações</Link>
    </div>
  );
}
