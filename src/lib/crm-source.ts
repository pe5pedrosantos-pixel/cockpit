/** De onde vem o funil da SOBE: do CRM próprio, se houver token; senão, do Pipedrive. */
import "server-only";
import { isPipedriveConfigured } from "@/lib/pipedrive/client";
import { syncPipedrive, type SyncResult } from "@/lib/pipedrive/sync";
import { isSobeCrmConfigured } from "@/lib/sobe/client";
import { SOBE_PROVIDER, syncSobeCrm } from "@/lib/sobe/sync";

export function crmSource() {
  return isSobeCrmConfigured()
    ? { provider: SOBE_PROVIDER, name: "CRM da SOBE", configured: true, readOnly: true }
    : { provider: "pipedrive", name: "Pipedrive", configured: isPipedriveConfigured(), readOnly: false };
}

export function syncCrm(): Promise<SyncResult> {
  return isSobeCrmConfigured() ? syncSobeCrm() : syncPipedrive();
}
