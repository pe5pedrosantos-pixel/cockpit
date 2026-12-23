import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { emBrands } from "@/lib/db/schema";
import { abrir } from "@/lib/email/cofre";
import { assinaturaVale } from "@/lib/email/resend";
import { registrarEvento, type EventoResend } from "@/lib/email/servico";

export const dynamic = "force-dynamic";

/** Entregas, aberturas, cliques e devoluções, avisados pelo Resend. Só com assinatura válida. */
export async function POST(req: Request, { params }: { params: Promise<{ marca: string }> }) {
  const { marca } = await params;
  const corpo = await req.text();
  if (corpo.length > 200_000) return NextResponse.json({ ok: false }, { status: 413 });
  const [m] = /^[a-f0-9]{32}$/.test(marca) ? await db.select().from(emBrands).where(eq(emBrands.publicId, marca)) : [];
  const segredo = m && abrir(m.webhookSecretEnc);
  if (!segredo || !assinaturaVale(segredo, req.headers, corpo)) return NextResponse.json({ ok: false }, { status: 401 });
  let ev: EventoResend;
  try {
    ev = JSON.parse(corpo);
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (typeof ev?.type === "string" && ev.type.startsWith("email.")) await registrarEvento(m, req.headers.get("svix-id")!, ev);
  return NextResponse.json({ ok: true });
}
