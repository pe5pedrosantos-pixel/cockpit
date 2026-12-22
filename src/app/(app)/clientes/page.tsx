import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { integrations } from "@/lib/db/schema";
import { ClientList } from "@/components/client-list";
import { CrmActivityList } from "@/components/crm-activities";
import { SyncButton } from "@/components/sync-button";
import { isPipedriveConfigured } from "@/lib/pipedrive/client";
import { getClients, getDueActivities } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function ClientesPage() {
  const configured = isPipedriveConfigured();
  const [clients, due, [integration]] = await Promise.all([
    getClients(),
    getDueActivities(),
    db.select().from(integrations).where(eq(integrations.provider, "pipedrive")),
  ]);
  const lastSyncAt = integration?.lastSyncAt ?? null;

  const ativos = clients.filter((c) => c.status === "cliente").length;
  const negociando = clients.filter((c) => c.status === "negociacao").length;

  return (
    <div className="page">
      <ClientList
        clients={clients}
        eyebrow={
          clients.length === 0
            ? "Nenhuma empresa sincronizada ainda"
            : `${ativos} ${ativos === 1 ? "cliente" : "clientes"}, ${negociando} em negociação`
        }
        actions={
          <SyncButton
            lastSyncAt={lastSyncAt?.toISOString() ?? null}
            configured={configured}
            auto
          />
        }
      >
        {due.length > 0 && (
          <section className="painel">
            <h2>Para hoje e atrasadas</h2>
            <CrmActivityList activities={due} />
          </section>
        )}
      </ClientList>
    </div>
  );
}
