import { NextResponse } from "next/server";
import { descadastrar } from "@/lib/email/servico";

export const dynamic = "force-dynamic";

/** Descadastro de um clique do Gmail e afins (RFC 8058): só POST tira da lista. */
export async function POST(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  await descadastrar((await params).token);
  return new NextResponse(null, { status: 200 });
}

/** Aberto por uma pessoa: leva para a página com o botão. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  return NextResponse.redirect(new URL(`/sair/${encodeURIComponent((await params).token)}`, req.url));
}
