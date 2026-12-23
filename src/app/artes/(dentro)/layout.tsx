import { Moldura } from "@/components/artes/moldura";
import { exigeCliente } from "@/lib/artes/acesso";
import { pecasDoCliente } from "@/lib/artes/servico";

export default async function DentroLayout({ children }: { children: React.ReactNode }) {
  const quem = await exigeCliente();
  const esperando = (await pecasDoCliente(quem)).filter((p) => p.status === "aprovacao").length;
  return (
    <Moldura esperando={esperando} nome={quem.pessoa.name} cliente={quem.cliente.name}>
      {children}
    </Moldura>
  );
}
