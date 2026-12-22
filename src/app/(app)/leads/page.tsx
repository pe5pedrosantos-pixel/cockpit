import { headers } from "next/headers";
import { desc } from "drizzle-orm";
import { db } from "@/lib/db";
import { leads } from "@/lib/db/schema";
import { FlowFunnel } from "@/components/motion/flow-funnel";
import { Num } from "@/components/motion/num";
import { FunnelSwitch } from "@/components/funnel-switch";
import { Hero } from "@/components/ui/hero";
import { ConnectSiteDialog, LeadsBoard, NewLeadDialog } from "@/components/leads-board";
import { LEAD_STAGES, OPEN_STAGES } from "@/lib/leads";
import { brl, currentMonthRef, todayISO } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function LeadsPage() {
  const rows = await db.select().from(leads).orderBy(desc(leads.createdAt));
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "cockpit-omega-six.vercel.app";
  const proto = h.get("x-forwarded-proto") ?? "https";
  const endpoint = `${proto}://${host}/api/leads`;

  const today = todayISO();
  const month = currentMonthRef();
  const open = rows.filter((l) => OPEN_STAGES.includes(l.stage as never));
  const unseen = rows.filter((l) => !l.seen).length;
  const pipeline = open.reduce((s, l) => s + Number(l.value ?? 0), 0);
  const wonMonth = rows
    .filter((l) => l.stage === "fechado" && l.stageChangedAt.toISOString().slice(0, 7) === month)
    .reduce((s, l) => s + Number(l.value ?? 0), 0);
  const overdue = open.filter((l) => l.nextStepDate && l.nextStepDate < today).length;

  const estagios = LEAD_STAGES.filter((e) => OPEN_STAGES.includes(e.key as never)).map((e) => {
    const list = open.filter((l) => l.stage === e.key);
    return { label: e.label, count: list.length, value: list.reduce((n, l) => n + Number(l.value ?? 0), 0) };
  });
  const resumo = [
    unseen > 0 && `${unseen} ${unseen === 1 ? "novo do site" : "novos do site"}`,
    overdue > 0 && `${overdue} com próximo passo atrasado`,
    wonMonth > 0 && `${brl(wonMonth)} fechados no mês`,
  ].filter(Boolean);

  const data = rows.map((l) => ({
    id: l.id,
    name: l.name,
    email: l.email,
    phone: l.phone,
    organization: l.organization,
    role: l.role,
    interest: l.interest,
    message: l.message,
    stage: l.stage,
    value: l.value,
    eventDate: l.eventDate,
    nextStep: l.nextStep,
    nextStepDate: l.nextStepDate,
    lostReason: l.lostReason,
    source: l.source,
    utmSource: l.utmSource,
    utmCampaign: l.utmCampaign,
    pageUrl: l.pageUrl,
    seen: l.seen,
    createdAt: l.createdAt.toISOString(),
  }));

  const quantos = `${open.length} ${open.length === 1 ? "lead aberto" : "leads abertos"}`;

  return (
    <div className="page">
      <Hero
        eyebrow={pipeline > 0 ? quantos : "Palestras, consultorias e mentorias"}
        title={pipeline > 0 ? <Num value={pipeline} as="brl" /> : quantos}
        detail={resumo.length > 0 ? resumo.join(", ") : undefined}
        actions={
          <>
            <FunnelSwitch current="pedro" />
            <ConnectSiteDialog endpoint={endpoint} />
            <NewLeadDialog />
          </>
        }
      >
        {open.length > 0 && <FlowFunnel stages={estagios} />}
      </Hero>

      {rows.length === 0 ? (
        <div className="painel text-ink-muted">
          Nenhum lead ainda. Conecte o formulário do site em “Conectar site” ou adicione um contato em
          “Novo lead”.
        </div>
      ) : (
        <LeadsBoard leads={data} />
      )}
    </div>
  );
}
