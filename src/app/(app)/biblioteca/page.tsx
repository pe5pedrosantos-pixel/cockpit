import { Library } from "@/components/library";
import { Hero } from "@/components/ui/hero";
import { bibliotecaPronta, getBiblioteca } from "@/lib/artes/biblioteca";
import { todayISO } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Biblioteca" };

export default async function BibliotecaPage({ searchParams }: { searchParams: Promise<{ cliente?: string; ver?: string }> }) {
  const q = await searchParams;
  const dados = (await bibliotecaPronta()) ? await getBiblioteca(q.cliente) : null;
  return (
    <div className="page">
      {dados ? (
        <Library key={dados.atual.id} dados={dados} ver={q.ver === "historico" ? "historico" : "banco"} hoje={todayISO()} uploadEnabled={Boolean(process.env.BLOB_READ_WRITE_TOKEN)} />
      ) : (
        <Hero eyebrow="Biblioteca" title="Nenhum cliente ativo ainda" />
      )}
    </div>
  );
}
