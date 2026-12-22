import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/auth";
import { CheckCircle2, XCircle } from "lucide-react";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { activities, integrations, leads, pipelineDeals } from "@/lib/db/schema";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Hero } from "@/components/ui/hero";
import { IntegrationHub, type HubNode } from "@/components/integration-hub";
import { isAiConfigured } from "@/lib/social/ai";
import { isStorageConfigured } from "@/lib/social/storage";
import { SyncButton } from "@/components/sync-button";
import { isPipedriveConfigured } from "@/lib/pipedrive/client";

export const dynamic = "force-dynamic";

export default async function IntegracoesPage() {
  if (!(await isAdmin())) redirect("/");
  const [[pipedrive], dealRows, actRows, siteLeads] = await Promise.all([
    db.select().from(integrations).where(eq(integrations.provider, "pipedrive")),
    db.select({ id: pipelineDeals.id }).from(pipelineDeals),
    db.select({ id: activities.id }).from(activities),
    db.select({ id: leads.id }).from(leads).where(eq(leads.source, "site")),
  ]);

  const configured = isPipedriveConfigured();
  const hasToken = !!process.env.PIPEDRIVE_API_TOKEN;
  const hasDomain = !!process.env.PIPEDRIVE_COMPANY_DOMAIN;
  const hasCronSecret = !!process.env.CRON_SECRET;
  const status = pipedrive?.status ?? "disconnected";
  const lastError = (pipedrive?.meta as { lastError?: string } | null)
    ?.lastError;
  const connected = status === "connected";

  const envRows = [
    { name: "PIPEDRIVE_API_TOKEN", ok: hasToken, required: true },
    { name: "PIPEDRIVE_COMPANY_DOMAIN", ok: hasDomain, required: true },
    { name: "CRON_SECRET", ok: hasCronSecret, required: false },
  ];

  const quando = pipedrive?.lastSyncAt?.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  });
  const claude = (process.env.MCP_SECRET ?? "").length >= 24;
  const nodes: HubNode[] = [
    {
      key: "pipedrive",
      name: "Pipedrive",
      what: "Negócios, empresas, contatos e atividades do funil da SOBE.",
      detail: quando ? `Última atualização: ${quando}.` : "Nenhuma atualização ainda.",
      on: connected,
      status: connected ? "Conectado" : status === "error" ? "Com erro" : "Não conectado",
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
      key: "sobe",
      name: "CRM da SOBE",
      what: "O funil próprio da SOBE, em crm.sobe.ae.",
      detail: "Ainda não ligado ao cockpit. Quando estiver, ele substitui o Pipedrive aqui.",
      on: false,
      status: "A conectar",
    },
  ];
  const ligados = nodes.filter((n) => n.on).length;

  return (
    <div className="page">
      <Hero eyebrow="Integrações" title={`${ligados} de ${nodes.length} sistemas ligados`}>
        <IntegrationHub
          nodes={nodes}
          actions={{
            pipedrive: (
              <SyncButton lastSyncAt={pipedrive?.lastSyncAt?.toISOString() ?? null} configured={configured} size="default" />
            ),
          }}
        />
      </Hero>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy text-sm font-bold text-on-navy">
              Pd
            </span>
            <div>
              <CardTitle className="text-base">Pipedrive</CardTitle>
              <p className="text-xs text-ink-muted">
                Leitura do funil comercial da SOBE
              </p>
            </div>
          </div>
          <Badge
            tone={
              connected ? "success" : status === "error" ? "danger" : "default"
            }
          >
            {connected
              ? "Conectado"
              : status === "error"
                ? "Com erro"
                : "Não conectado"}
          </Badge>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-ink/[0.025] p-4">
            <div className="text-sm">
              <p className="font-medium">
                {pipedrive?.lastSyncAt
                  ? `Última sincronização: ${pipedrive.lastSyncAt.toLocaleString(
                      "pt-BR",
                      {
                        timeZone: "America/Sao_Paulo",
                        dateStyle: "short",
                        timeStyle: "short",
                      }
                    )}`
                  : "Nenhuma sincronização realizada ainda."}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                {dealRows.length} negócios e {actRows.length} atividades no
                banco local.
              </p>
            </div>
            <SyncButton
              lastSyncAt={pipedrive?.lastSyncAt?.toISOString() ?? null}
              configured={configured}
              size="default"
            />
          </div>

          {lastError && status === "error" && (
            <p className="rounded-lg bg-attention-bg px-3 py-2 text-sm text-coral">
              {lastError}
            </p>
          )}

          <div>
            <p className="mb-2 text-[14px] font-semibold text-ink">
              Variáveis de ambiente
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {envRows.map((v) => (
                <div
                  key={v.name}
                  className="flex items-center justify-between rounded-lg border border-border px-3 py-2"
                >
                  <code className="text-xs">{v.name}</code>
                  {v.ok ? (
                    <span className="flex items-center gap-1 text-xs font-medium text-money">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Definido
                    </span>
                  ) : (
                    <span
                      className={`flex items-center gap-1 text-xs font-medium ${v.required ? "text-coral" : "text-ink-muted"}`}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      {v.required ? "Faltando" : "Opcional"}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-border p-4 text-sm">
            <p className="font-medium">Como funciona</p>
            <p className="mt-2 text-ink-muted">
              A plataforma lê pipelines, etapas, negócios, organizações,
              pessoas, usuários e atividades da API v2 do Pipedrive e guarda uma
              cópia local — assim nenhuma tela depende da API em tempo real. A
              sincronização roda automaticamente uma vez por dia, quando você
              abre o funil com dados de mais de 30 minutos, e sempre que você
              clica em “Sincronizar agora”. Nada é escrito de volta no
              Pipedrive: o pipeline continua sendo gerenciado lá.
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              As chaves ficam apenas no servidor e nunca são expostas ao
              navegador.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
