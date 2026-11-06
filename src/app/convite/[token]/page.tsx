import { Wordmark } from "@/components/wordmark";
import { findInvite } from "@/lib/actions/team";
import { InviteForm } from "./invite-form";

export const dynamic = "force-dynamic";

export default async function ConvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const invite = await findInvite(token);

  return (
    <main className="grid min-h-screen md:grid-cols-[1fr_1.1fr]">
      <div className="flex items-center justify-center bg-sidebar px-8 py-14 md:py-8">
        <Wordmark tone="light" size="lg" tagline="Vendas e entregas" />
      </div>
      <div className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-[19rem]">
          {invite ? (
            <>
              <h1 className="font-display text-[22px] font-extrabold tracking-[-0.02em]">
                Olá, {invite.name.split(" ")[0]}
              </h1>
              <p className="mt-1.5 text-[13.5px] text-ink-muted">
                Crie sua senha para entrar no cockpit com {invite.email}.
              </p>
              <InviteForm token={token} />
            </>
          ) : (
            <>
              <h1 className="font-display text-[22px] font-extrabold tracking-[-0.02em]">
                Link inválido
              </h1>
              <p className="mt-1.5 text-[13.5px] text-ink-muted">
                Este link expirou ou já foi usado. Peça um novo para quem te convidou.
              </p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
