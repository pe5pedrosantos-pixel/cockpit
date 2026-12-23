import type { Metadata } from "next";
import Link from "next/link";
import { Porta } from "@/components/artes/capa";
import { NovaSenha } from "@/components/artes/porta";
import { pessoaDoLink } from "@/lib/artes/acesso";
import { primeiroNome } from "@/lib/artes/regras";

export const metadata: Metadata = { title: "Criar senha", referrer: "no-referrer" };
export default async function SenhaPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const quem = await pessoaDoLink(token);
  if (!quem)
    return (
      <Porta titulo="Este link já foi.">
        <form><h2>Link usado ou vencido</h2><p className="text-[17px]">Se já criou a senha, é só entrar. Se não, peça outro link.</p>
          <p className="flex flex-wrap gap-5 font-semibold underline underline-offset-4"><Link href="/artes/entrar">Entrar</Link><Link href="/artes/esqueci">Pedir outro link</Link></p></form>
      </Porta>
    );
  return <Porta titulo={`Oi, ${primeiroNome(quem.p.name)}.`}><NovaSenha token={token} email={quem.p.email} /></Porta>;
}
