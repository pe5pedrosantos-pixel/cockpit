import { BrandPanel } from "@/components/wordmark";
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
    <main className="grid min-h-screen gap-3.5 p-3.5 max-md:grid-rows-[auto_1fr] md:grid-cols-[1fr_1.1fr]">
      <BrandPanel />
      <div className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-[21rem]">
          {invite ? (
            <>
              <h1 className="font-display text-[36px] font-extrabold leading-none tracking-[-0.045em]">
                Olá, {invite.name.split(" ")[0]}
              </h1>
              <p className="mt-1.5 text-[15px] text-ink-muted">
                Crie sua senha para entrar no cockpit com {invite.email}.
              </p>
              <InviteForm token={token} />
            </>
          ) : (
            <>
              <h1 className="font-display text-[36px] font-extrabold leading-none tracking-[-0.045em]">
                Link inválido
              </h1>
              <p className="mt-1.5 text-[15px] text-ink-muted">
                Este link expirou ou já foi usado. Peça um novo para quem te convidou.
              </p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
