import { asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { Editor } from "@/components/email/editor";
import { Relatorio } from "@/components/email/relatorio";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { emCampaigns, emSegments, emSends } from "@/lib/db/schema";
import { acharMarca, contar, emailPronto, enviadosHoje, faltaNaMarca, lerBlocos, lerRegras, linksClicados, numerosDaCampanha, virarAgendadas } from "@/lib/email/servico";
import { isStorageConfigured } from "@/lib/social/storage";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata = { title: "Campanha" };

export default async function CampanhaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id) || !(await emailPronto())) notFound();
  await virarAgendadas();
  const [c] = await db.select().from(emCampaigns).where(eq(emCampaigns.id, Number(id)));
  if (!c) notFound();
  const m = await acharMarca(c.brandId);
  const visual = { name: m.name, color: m.color, logoUrl: m.logoUrl, footerAddress: m.footerAddress, footerReason: m.footerReason };
  const conteudo = { subject: c.subject, preheader: c.preheader, blocks: lerBlocos(c.blocks) };

  if (c.status === "rascunho") {
    const [sessao, base, segmentos, hoje] = await Promise.all([
      getSession(),
      contar(m.id, []),
      db.select().from(emSegments).where(eq(emSegments.brandId, m.id)).orderBy(asc(emSegments.name)),
      enviadosHoje(m.id),
    ]);
    const comNumero = await Promise.all(segmentos.map(async (s) => ({ id: s.id, name: s.name, ativos: (await contar(m.id, lerRegras(s.rules))).ativos })));
    return (
      <Editor
        campanha={{ id: c.id, title: c.title, segmentId: c.segmentId, ...conteudo }}
        marca={{ ...visual, slug: m.slug, remetente: m.fromLocal && m.domain ? `${m.fromLocal}@${m.domain}` : null, fromName: m.fromName ?? m.name, replyTo: m.replyTo }}
        base={base.ativos}
        segmentos={comNumero}
        cabemHoje={Math.max(0, m.dailyLimit - hoje)}
        porDia={m.dailyLimit}
        falta={m.paused ? [`Envios parados: ${m.pauseReason}`] : faltaNaMarca(m)}
        podeSubir={isStorageConfigured()}
        meuEmail={sessao?.email ?? ""}
      />
    );
  }
  const [n, links, pessoas] = await Promise.all([
    numerosDaCampanha(c.id),
    linksClicados(c.id),
    db.select().from(emSends).where(eq(emSends.campaignId, c.id)).orderBy(asc(emSends.email)).limit(500),
  ]);
  return (
    <Relatorio
      campanha={{
        id: c.id, title: c.title, status: c.status, nota: c.statusNote, publico: c.audience ?? "Toda a base", autor: c.approvedBy, ...conteudo,
        quando: (c.scheduledAt ?? c.sentAt)?.toISOString() ?? null, agendada: !!c.scheduledAt,
      }}
      marca={{ ...visual, slug: m.slug }}
      n={n}
      links={links}
      pessoas={pessoas.map((s) => ({ id: s.id, email: s.email, status: s.status, erro: s.error, abriu: s.openCount, clicou: s.clickCount, saiu: !!s.unsubscribedAt }))}
    />
  );
}
