import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { emCampaigns } from "@/lib/db/schema";
import { rotinaDiaria } from "@/lib/artes/avisos";
import { artesPronto } from "@/lib/artes/servico";
import { emailPronto, processar, virarAgendadas } from "@/lib/email/servico";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Uma vez por dia: termina envio que ficou pela metade e fecha as agendadas. Também lembra os clientes das artes. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ ok: false, message: "CRON_SECRET não configurado." }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ ok: false }, { status: 401 });
  if (await artesPronto()) await rotinaDiaria().catch((e) => console.error("[artes] rotina", e instanceof Error ? e.message : e));
  if (!(await emailPronto())) return NextResponse.json({ ok: true, message: "E-mail ainda não preparado." });
  await virarAgendadas();
  const pendentes = await db.select({ id: emCampaigns.id }).from(emCampaigns).where(eq(emCampaigns.status, "enviando"));
  const fim = Date.now() + 240_000;
  for (const c of pendentes) {
    const sobra = fim - Date.now();
    if (sobra < 5_000) break;
    await processar(c.id, sobra).catch((e) => console.error("[email] cron", c.id, e instanceof Error ? e.message : e));
  }
  return NextResponse.json({ ok: true, campanhas: pendentes.length });
}
