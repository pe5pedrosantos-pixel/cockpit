/**
 * Leitura do CRM da SOBE (crm.sobe.ae). SOMENTE servidor e SOMENTE leitura:
 * uma chamada traz o retrato inteiro do funil.
 */
import "server-only";
import { z } from "zod";

export const CRM_URL = (process.env.SOBE_CRM_URL?.trim() || "https://crm.sobe.ae").replace(/\/$/, "");

const token = () => process.env.SOBE_CRM_TOKEN?.trim() || null;

/** Com o token presente, o CRM da SOBE é a fonte do funil no lugar do Pipedrive. */
export const isSobeCrmConfigured = () => token() !== null;

const texto = z.string().nullish();
const numero = z.coerce.number().nullish();

const retrato = z.object({
  etapas: z.array(z.object({ id: z.string(), nome: z.string(), posicao: z.coerce.number(), tipo: z.string() })),
  negocios: z.array(
    z.object({
      id: z.string(),
      titulo: texto,
      empresa_id: texto,
      contato_id: texto,
      responsavel_id: texto,
      etapa_id: texto,
      status: z.string(),
      valor_total: numero,
      fee_mensal: numero,
      duracao_meses: numero,
      fechamento_previsto: texto,
      ganho_em: texto,
      criado_em: texto,
      atualizado_em: texto,
    })
  ),
  empresas: z.array(z.object({ id: z.string(), nome: texto, relacionamento: texto, tem_cnpj: z.boolean().nullish() })),
  contatos: z.array(
    z.object({
      id: z.string(),
      nome: texto,
      empresa_id: texto,
      emails: z.array(z.string()).nullish(),
      telefones: z.array(z.string()).nullish(),
    })
  ),
  atividades: z.array(
    z.object({
      id: z.string(),
      tipo: texto,
      assunto: texto,
      quando: texto,
      feita: z.boolean(),
      negocio_id: texto,
      empresa_id: texto,
      responsavel_id: texto,
    })
  ),
  responsaveis: z.array(z.object({ id: z.string(), nome: texto })),
});
export type Retrato = z.infer<typeof retrato>;

/** Erro com texto que pode aparecer na tela. */
export class SobeCrmError extends Error {}

export async function lerRetrato(): Promise<Retrato> {
  const t = token();
  if (!t) throw new SobeCrmError("O CRM da SOBE ainda não está configurado.");
  let res: Response;
  try {
    res = await fetch(`${CRM_URL}/api/public/v1/espelho`, {
      headers: { Authorization: `Bearer ${t}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new SobeCrmError("Não foi possível falar com o CRM da SOBE agora.");
  }
  if (res.status === 401 || res.status === 403)
    throw new SobeCrmError("O CRM da SOBE recusou o token. Gere outro em Integrações, no CRM, e troque SOBE_CRM_TOKEN.");
  if (!res.ok) throw new SobeCrmError(`O CRM da SOBE respondeu com erro ${res.status}.`);
  const lido = retrato.safeParse(await res.json().catch(() => null));
  if (!lido.success) {
    console.error("[sobe-crm]", lido.error.issues.slice(0, 3));
    throw new SobeCrmError("O CRM da SOBE respondeu num formato inesperado.");
  }
  return lido.data;
}
