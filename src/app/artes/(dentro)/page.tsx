import { Artes } from "@/components/artes/artes";
import { exigeCliente } from "@/lib/artes/acesso";
import { hojeSP, porData } from "@/lib/artes/regras";
import { pecasDoCliente } from "@/lib/artes/servico";

export default async function ArtesPage() {
  const quem = await exigeCliente();
  return <Artes pecas={porData(await pecasDoCliente(quem))} hoje={hojeSP()} cliente={quem.cliente.name} clienteId={quem.cliente.id} />;
}
