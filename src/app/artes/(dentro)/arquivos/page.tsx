import type { Metadata } from "next";
import { Arquivos } from "@/components/artes/arquivos";
import { exigeCliente } from "@/lib/artes/acesso";
import { arquivosDe } from "@/lib/artes/servico";

export const metadata: Metadata = { title: "Arquivos" };

export default async function ArquivosPage() {
  const quem = await exigeCliente();
  const lista = await arquivosDe(quem.cliente.id);
  return (
    <Arquivos
      clienteId={quem.cliente.id}
      ligado={Boolean(process.env.BLOB_READ_WRITE_TOKEN)}
      arquivos={lista.map((a) => ({ id: a.id, nome: a.name, url: a.url, tipo: a.contentType, tamanho: a.size, autor: a.fromClient ? a.author : "Equipe PE5", meu: a.fromClient, em: a.createdAt.toISOString() }))}
    />
  );
}
