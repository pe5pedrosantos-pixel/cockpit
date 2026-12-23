import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { acharEnvio, descadastrar } from "@/lib/email/servico";
import { sobre } from "@/lib/email/render";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sair da lista", robots: { index: false, follow: false } };

/** Página pública de descadastro. Mostra a marca de quem enviou, nunca o cockpit. */
export default async function SairPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ ok?: string }> }) {
  const { token } = await params;
  const { ok } = await searchParams;
  const l = await acharEnvio(token);
  const fora = !!ok || (!!l?.pessoa && l.pessoa.status !== "ativo");

  async function sair() {
    "use server";
    await descadastrar(token);
    redirect(`/sair/${token}?ok=1`);
  }

  const cor = l?.marca.color ?? "#15161a";
  return (
    <main style={{ colorScheme: "light", background: "#f4f4f1", color: "#15161a" }} className="grid min-h-screen place-items-center p-5">
      <div className="w-full max-w-md rounded-[28px] bg-white p-8" style={{ borderTop: `10px solid ${cor}` }}>
        {!l ? (
          <>
            <h1 className="text-[30px] font-extrabold leading-tight tracking-[-0.035em]">{token === "teste" ? "Este é um e-mail de teste" : "Link inválido"}</h1>
            <p className="mt-3 text-[16px] text-[#5c5d64]">
              {token === "teste" ? "No e-mail de verdade, este link tira a pessoa da lista." : "Não encontramos este e-mail. Responda a mensagem que você recebeu e peça para sair."}
            </p>
          </>
        ) : fora ? (
          <>
            <h1 className="text-[30px] font-extrabold leading-tight tracking-[-0.035em]">Pronto, você saiu</h1>
            <p className="mt-3 text-[16px] text-[#5c5d64]">{l.envio.email} não recebe mais e-mails de {l.marca.name}.</p>
          </>
        ) : (
          <>
            <h1 className="text-[30px] font-extrabold leading-tight tracking-[-0.035em]">Quer sair da lista de {l.marca.name}?</h1>
            <p className="mt-3 text-[16px] text-[#5c5d64]">{l.envio.email} deixa de receber estes e-mails na hora.</p>
            <form action={sair} className="mt-6">
              <button type="submit" className="h-12 w-full cursor-pointer rounded-[13px] text-[16px] font-bold" style={{ background: cor, color: sobre(cor) }}>
                Sair da lista
              </button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
