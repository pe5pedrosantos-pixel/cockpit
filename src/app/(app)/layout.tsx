import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { CrmProvider } from "@/components/crm-context";
import { crmSource } from "@/lib/crm-source";
import { Shell } from "@/components/shell";
import { currentMonthRef } from "@/lib/format";
import { OPEN_STAGES } from "@/lib/leads";
import { getMonthSummaries } from "@/lib/queries";
import type { Area } from "@/lib/areas";

export const dynamic = "force-dynamic";
/** uma tela travada falha em 1 minuto, não segura a instância por 5 */
export const maxDuration = 60;

/** Quantas pendências cada área tem, para a barra lateral. */
async function pendencias(admin: boolean): Promise<Partial<Record<Area, number>>> {
  const etapas = sql.join(OPEN_STAGES.map((s) => sql`${s}`), sql`, `);
  const [{ rows }, social] = await Promise.all([
    db.execute(sql`
      select
        (select count(*) from leads where stage in (${etapas}))
          + (select count(*) from pipeline_deals where status = 'open') as funil,
        (select count(*) from tasks where status <> 'CONCLUIDA') as tarefas,
        (select count(*) from finance_entries
          where nf_status = 'pendente' and month_ref <= ${currentMonthRef()}) as grana
    `),
    // a aba Social cria as próprias tabelas: antes disso, não há o que contar
    db
      .execute(sql`select count(*) as n from sm_posts where status = 'aguardando_ok'`)
      .then((r) => Number(r.rows[0]?.n ?? 0))
      .catch(() => 0),
  ]);
  const r = rows[0] ?? {};
  return {
    funil: Number(r.funil ?? 0),
    tarefas: Number(r.tarefas ?? 0),
    grana: admin ? Number(r.grana ?? 0) : 0,
    social,
  };
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  // colaborador desativado (ou sessão inválida) volta para o login
  if (!session) redirect("/login");
  const fonte = crmSource();
  const admin = session.role === "admin";

  const [summaries, counts] = await Promise.all([
    getMonthSummaries(currentMonthRef()),
    pendencias(admin),
  ]);

  return (
    <CrmProvider value={{ readOnly: fonte.readOnly, name: fonte.name }}>
    <Shell
      brands={summaries.map((s) => ({
        name: s.company.name,
        slug: s.company.slug,
        percent: s.totalPlanned > 0 ? s.percent : null,
      }))}
      counts={{ ...counts, entregas: summaries.reduce((n, s) => n + s.remaining, 0) }}
      isAdmin={admin}
      userName={session.name ?? session.email}
    >
      {children}
    </Shell>
    </CrmProvider>
  );
}
