import "server-only";
import { notInArray, or, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { activities, integrations, pdOrganizations, pdPersons, pipelineDeals } from "@/lib/db/schema";
import type { SyncResult } from "@/lib/pipedrive/sync";
import { lerRetrato, SobeCrmError } from "./client";
import { mapear } from "./map";

export const SOBE_PROVIDER = "sobe_crm";

async function registra(status: "connected" | "error", meta: Record<string, unknown>, syncedAt?: Date) {
  await db
    .insert(integrations)
    .values({ provider: SOBE_PROVIDER, status, lastSyncAt: syncedAt ?? null, meta })
    .onConflictDoUpdate({
      target: integrations.provider,
      // num erro, preserva o que a última leitura boa guardou (as etapas)
      set: {
        status,
        meta: sql`coalesce(${integrations.meta}, '{}'::jsonb) || ${JSON.stringify(meta)}::jsonb`,
        ...(syncedAt ? { lastSyncAt: syncedAt } : {}),
      },
    });
}

/** CRM da SOBE → espelho local. Nada é escrito no CRM. */
export async function syncSobeCrm(): Promise<SyncResult> {
  const syncedAt = new Date();
  try {
    const retrato = await lerRetrato();
    // funil vazio quase certamente é falha do outro lado: não apaga o espelho
    if (retrato.negocios.length === 0 || retrato.etapas.length === 0)
      throw new SobeCrmError("O CRM da SOBE não devolveu nenhum negócio. Mantive os dados anteriores.");
    const m = mapear(retrato, syncedAt);

    await db.transaction(async (tx) => {
      await tx.execute(sql`set local lock_timeout = '15s'`);
      await tx.execute(sql`set local statement_timeout = '45s'`);
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('pipedrive_sync'))`);

      const ex = (c: string) => sql.raw(`excluded.${c}`);
      for (let i = 0; i < m.deals.length; i += 200) {
        await tx
          .insert(pipelineDeals)
          .values(m.deals.slice(i, i + 200))
          .onConflictDoUpdate({
            target: pipelineDeals.pipedriveId,
            set: {
              title: ex("title"),
              orgId: ex("org_id"),
              orgName: ex("org_name"),
              personId: ex("person_id"),
              personName: ex("person_name"),
              ownerId: ex("owner_id"),
              ownerName: ex("owner_name"),
              value: ex("value"),
              currency: ex("currency"),
              pipelineId: ex("pipeline_id"),
              pipelineName: ex("pipeline_name"),
              stageId: ex("stage_id"),
              stageName: ex("stage_name"),
              stageOrder: ex("stage_order"),
              status: ex("status"),
              expectedCloseDate: ex("expected_close_date"),
              wonTime: ex("won_time"),
              isRecurring: ex("is_recurring"),
              monthlyValue: ex("monthly_value"),
              contractMonths: ex("contract_months"),
              lastActivityAt: ex("last_activity_at"),
              nextActivityAt: ex("next_activity_at"),
              nextActivitySubject: ex("next_activity_subject"),
              addTime: ex("add_time"),
              updateTime: ex("update_time"),
              raw: ex("raw"),
              syncedAt: ex("synced_at"),
            },
          });
      }
      await tx.delete(activities);
      await tx
        .delete(pipelineDeals)
        .where(or(isNull(pipelineDeals.pipedriveId), notInArray(pipelineDeals.pipedriveId, m.deals.map((d) => d.pipedriveId))));

      const locais = await tx.select({ id: pipelineDeals.id, n: pipelineDeals.pipedriveId }).from(pipelineDeals);
      const local = new Map(locais.map((d) => [d.n, d.id]));
      const acts = m.activities.map((a) => ({
        ...a,
        dealId: a.dealPipedriveId ? (local.get(a.dealPipedriveId) ?? null) : null,
      }));
      for (let i = 0; i < acts.length; i += 300) await tx.insert(activities).values(acts.slice(i, i + 300));

      await tx.delete(pdOrganizations);
      for (let i = 0; i < m.orgs.length; i += 300) await tx.insert(pdOrganizations).values(m.orgs.slice(i, i + 300));
      await tx.delete(pdPersons);
      for (let i = 0; i < m.persons.length; i += 300) await tx.insert(pdPersons).values(m.persons.slice(i, i + 300));
    });

    await registra(
      "connected",
      {
        lastError: null,
        etapas: retrato.etapas.map((e) => ({ nome: e.nome, posicao: e.posicao, tipo: e.tipo })),
      },
      syncedAt
    );
    return {
      ok: true,
      deals: m.deals.length,
      activities: m.activities.length,
      message: `${m.deals.length} negócios e ${m.activities.length} atividades atualizados.`,
      syncedAt,
    };
  } catch (e) {
    if (!(e instanceof SobeCrmError)) console.error("[sobe-crm]", e);
    const message = e instanceof SobeCrmError ? e.message : "Falha ao atualizar com o CRM da SOBE.";
    await registra("error", { lastError: message });
    return { ok: false, deals: 0, activities: 0, message, syncedAt };
  }
}
