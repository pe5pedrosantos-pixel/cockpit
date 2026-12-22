import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/auth";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { activities, integrations, leads, pipelineDeals } from "@/lib/db/schema";
import { Hero } from "@/components/ui/hero";
import { IntegrationHub, type HubNode } from "@/components/integration-hub";
import { isAiConfigured } from "@/lib/social/ai";
import { isStorageConfigured } from "@/lib/social/storage";
import { SyncButton } from "@/components/sync-button";
import { crmSource } from "@/lib/crm-source";

export const dynamic = "force-dynamic";

export default async function IntegracoesPage() {
  if (!(await isAdmin())) redirect("/");
  const fonte = crmSource();
  const sobe = fonte.readOnly;
  const [[pipedrive], dealRows, actRows, siteLeads] = await Promise.all([
    db.select().from(integrations).where(eq(integrations.provider, fonte.provider)),
    db.select({ id: pipelineDeals.id }).from(pipelineDeals),
    db.select({ id: activities.id }).from(activities),
    db.select({ id: leads.id }).from(leads).where(eq(leads.source, "site")),
  ]);

  const configured = fonte.configured;
  const status = pipedrive?.status ?? "disconnected";
  const lastError = (pipedrive?.meta as { lastError?: string } | null)
    ?.lastError;
  const connected = status === "connected";


  const quando = pipedrive?.lastSyncAt?.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  });
  const claude = (process.env.MCP_SECRET ?? "").length >= 24;
  const nodes: HubNode[] = [
    {
      key: "sobe",
      name: "CRM da SOBE",
      what: "O funil da SOBE em crm.sobe.ae: negócios, empresas, contatos e atividades.",
      detail: !sobe
        ? "Falta a chave de acesso. Enquanto isso, o funil mostra os dados do Pipedrive."
        : quando
          ? `Última atualização: ${quando}.`
          : "Abra o funil para fazer a primeira leitura.",
      on: sobe && connected,
      status: !sobe ? "A conectar" : connected ? "Conectado" : status === "error" ? "Com erro" : "Aguardando leitura",
    },
    {
      key: "site",
      name: "Site",
      what: "O formulário do site cria leads no funil Pedro Santos.",
      detail: `${siteLeads.length} ${siteLeads.length === 1 ? "lead veio" : "leads vieram"} do site até hoje.`,
      on: siteLeads.length > 0,
      status: siteLeads.length > 0 ? "Recebendo leads" : "Sem leads ainda",
    },
    {
      key: "claude",
      name: "Claude",
      what: "O agente que produz os posts, responde solicitações e registra métricas.",
      detail: "O endereço do conector fica em Social, na aba Conexões.",
      on: claude,
      status: claude ? "Conectado" : "Não conectado",
    },
    {
      key: "ia",
      name: "IA nas telas",
      what: "Ideias, legendas e análises geradas dentro da aba Social.",
      detail: "Usa a chave da API da Anthropic, cobrada por uso.",
      on: isAiConfigured(),
      status: isAiConfigured() ? "Ligada" : "Desligada",
    },
    {
      key: "arquivos",
      name: "Arquivos",
      what: "Guarda as artes, os vídeos e os PDFs dos posts.",
      detail: "Armazenamento na Vercel.",
      on: isStorageConfigured(),
      status: isStorageConfigured() ? "Conectado" : "Não conectado",
    },
    {
      key: "pipedrive",
      name: "Pipedrive",
      what: sobe ? "O funil antigo da SOBE. O cockpit não lê mais daqui." : "Fonte provisória do funil da SOBE.",
      detail: sobe ? "Substituído pelo CRM da SOBE." : quando ? `Última atualização: ${quando}.` : "Nenhuma atualização ainda.",
      on: !sobe && connected,
      status: sobe ? "Aposentado" : connected ? "Conectado" : "Não conectado",
    },
  ];
  const ligados = nodes.filter((n) => n.on).length;

  return (
    <div className="page">
      <Hero eyebrow="Integrações" title={`${ligados} de ${nodes.length} sistemas ligados`}>
        <IntegrationHub
          nodes={nodes}
          actions={{
            [sobe ? "sobe" : "pipedrive"]: (
              <SyncButton lastSyncAt={pipedrive?.lastSyncAt?.toISOString() ?? null} configured={configured} size="default" />
            ),
          }}
        />
      </Hero>

      {lastError && status === "error" && (
        <p className="rounded-xl bg-attention-bg px-4 py-3 text-coral">{lastError}</p>
      )}

      <section className="painel">
        <h2>Funil da SOBE</h2>
        <p className="text-ink-muted">
          {dealRows.length} negócios e {actRows.length} atividades guardados aqui, vindos do {fonte.name}. A leitura
          acontece uma vez por dia, quando você abre o funil com dados de mais de 30 minutos, e quando você clica em
          atualizar.
          {sobe && " O cockpit só lê: criar e mover negócios continua sendo no CRM."}
        </p>
      </section>
    </div>
  );
}
