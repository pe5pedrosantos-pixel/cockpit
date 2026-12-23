"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { avisarDepois, criarAcessoCliente, desativarAcessoCliente, lembrarCliente, ligarAvisos } from "@/lib/artes/avisos";
import { ArtesError, arquivoDoCliente, clientesDasPecas, decidir, enviarArte, guardarArquivosDaEquipe, guardarManuais, registrarPublicacao, salvarMarca, tirarArquivoDaEquipe, tirarManual, type Autor } from "@/lib/artes/servico";

type Result = { ok: boolean; message: string };

async function run(fn: (autor: Autor) => Promise<string>): Promise<Result> {
  try {
    const s = await getSession();
    if (!s) throw new Error("Não autenticado");
    const message = await fn({ autor_nome: s.name?.trim() || s.email, autor_email: s.email });
    revalidatePath("/entregas", "layout");
    return { ok: true, message };
  } catch (e) {
    if (e instanceof ArtesError) return { ok: false, message: e.message };
    if (e instanceof z.ZodError) return { ok: false, message: e.issues[0]?.message ?? "Confira os campos." };
    console.error("[artes]", e);
    return { ok: false, message: "Algo deu errado. Tente de novo." };
  }
}

const id = z.string().min(1).max(200);

export async function aprovarParaCliente(itens: { entregaId: string; versaoId: string }[]): Promise<Result> {
  return run(async (autor) => {
    const lista = z.array(z.object({ entregaId: id, versaoId: id })).min(1).max(60).parse(itens);
    let feitas = 0;
    // o e-mail sai depois da resposta; se parar no meio, avisa das que foram
    const avisar = () => after(async () => avisarDepois(await clientesDasPecas(lista.slice(0, feitas).map((i) => i.entregaId))));
    for (const i of lista) {
      try {
        await decidir({ entrega_id: i.entregaId, versao_id: i.versaoId, decisao: "aprovado", comentario: "", ...autor });
        feitas++;
      } catch (e) {
        const m = e instanceof ArtesError ? e.message : "Falha no envio.";
        if (feitas === 0) throw new ArtesError(m);
        avisar();
        throw new ArtesError(`${feitas} de ${lista.length} foram para o cliente. A próxima parou: ${m}`);
      }
    }
    avisar();
    return feitas === 1 ? "Aprovada. A arte foi para o cliente." : `${feitas} artes aprovadas e enviadas ao cliente.`;
  });
}

export async function pedirAjusteInterno(entregaId: string, versaoId: string, comentario: string): Promise<Result> {
  return run(async (autor) => {
    const texto = z.string().trim().min(1, "Escreva o que precisa mudar.").max(2000).parse(comentario);
    await decidir({ entrega_id: id.parse(entregaId), versao_id: id.parse(versaoId), decisao: "ajuste", comentario: texto, ...autor });
    return "Ajuste registrado. A arte não foi para o cliente.";
  });
}

const nova = z.object({
  entrega_id: id.optional(),
  cliente_id: z.string().min(1, "Escolha o cliente."),
  titulo: z.string().trim().min(1, "Dê um título para a arte.").max(200),
  rede: z.string().trim().min(1, "Escolha a rede.").max(80),
  formato: z.string().trim().min(1, "Escolha o formato.").max(80),
  data_pub: z.iso.date("Informe a data de publicação."),
  legenda: z.string().trim().max(5000),
  cta: z.string().trim().max(300),
  arquivos: z
    .array(z.object({ url: z.url(), nome: z.string().max(300), tipo: z.string().max(100) }))
    .min(1, "Anexe pelo menos um arquivo.")
    .max(20, "São até 20 arquivos por arte."),
});

export async function enviarParaAprovacao(input: z.infer<typeof nova>): Promise<Result> {
  return run(async (autor) => {
    const d = nova.parse(input);
    if (d.arquivos.some((a) => !new URL(a.url).hostname.endsWith(".public.blob.vercel-storage.com")))
      throw new ArtesError("Os arquivos precisam ser enviados por aqui.");
    await enviarArte({ ...d, ...autor });
    return "Arte na aprovação interna. Ela só vai para o cliente depois do seu OK.";
  });
}

export async function marcarPublicada(entregaId: string, link: string): Promise<Result> {
  return run(async (autor) => {
    const url = z.union([z.literal(""), z.url("Cole o link completo da publicação.")]).parse(link.trim());
    await registrarPublicacao({ entrega_id: id.parse(entregaId), link: url, ...autor });
    return "Publicação registrada.";
  });
}

// ─── avisos e acessos ─────────────────────────────────────────────────────

export async function mudarAvisos(clienteId: string, ligado: boolean): Promise<Result> {
  return run(async (autor) => {
    await ligarAvisos({ cliente_id: id.parse(clienteId), ligado: z.boolean().parse(ligado), ...autor });
    return ligado ? "Avisos ligados." : "Avisos desligados.";
  });
}

export async function lembrarAgora(clienteId: string, entregaId?: string): Promise<Result> {
  return run(async (autor) => {
    const n = await lembrarCliente({ cliente_id: id.parse(clienteId), entrega_id: entregaId ? id.parse(entregaId) : undefined, ...autor });
    if (n === 0) throw new ArtesError("Nenhum e-mail saiu: não há arte pendente ou o cliente já foi lembrado há pouco.");
    return n === 1 ? "Lembrete enviado para 1 pessoa." : `Lembrete enviado para ${n} pessoas.`;
  });
}

/** Acesso de cliente é decisão do admin, como a equipe do cockpit. */
async function soAdmin() {
  if ((await getSession())?.role !== "admin") throw new ArtesError("Só o Pedro mexe nos acessos dos clientes.");
}

export async function criarAcesso(input: { clienteId: string; nome: string; email: string }): Promise<Result & { link?: string }> {
  let link: string | undefined;
  const r = await run(async (autor) => {
    await soAdmin();
    const d = z
      .object({
        clienteId: z.string().min(1, "Escolha o cliente."),
        nome: z.string().trim().min(2, "Escreva o nome da pessoa.").max(120),
        email: z.string().trim().toLowerCase().pipe(z.email("Confira o e-mail.")),
      })
      .parse(input);
    const acesso = await criarAcessoCliente({ cliente_id: d.clienteId, nome: d.nome, email: d.email, ...autor });
    link = acesso.link;
    return acesso.email_enviado
      ? `Convite enviado para ${d.email}. O link vale 7 dias e só funciona uma vez.`
      : "Link pronto, mas o e-mail não saiu: copie e mande pelo WhatsApp. Vale 7 dias e só funciona uma vez.";
  });
  return { ...r, link };
}

export async function desativarAcesso(email: string): Promise<Result> {
  return run(async (autor) => {
    await soAdmin();
    await desativarAcessoCliente({ email: z.email().parse(email), ...autor });
    return "Acesso desativado.";
  });
}

// ─── marcas e arquivos ────────────────────────────────────────────────────

const curto = z.string().trim().max(300);
const longo = z.string().trim().max(4000);
const linhas = z.array(z.string().trim().min(1).max(500)).max(60);
const hex = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "Confira a cor: use o código com 6 letras ou números, como #AADC21.");
const site = z.union([z.literal(""), z.url({ protocol: /^https$/, error: "Os links precisam começar com https://" }).max(500)]);
const marcaEditada = z.object({
  nome: z.string().trim().min(2, "Escreva o nome da marca.").max(80),
  cor: hex,
  marca: z.object({
    tagline: curto, descricao: longo, publico: longo, tom: longo, assinatura: curto,
    cores: z.array(z.object({ hex, nome: curto, uso: curto })).max(20),
    fontes: z.array(z.object({ nome: curto.min(1, "Dê um nome para cada letra."), uso: curto })).max(12),
    pilares: linhas, redes: linhas, formatos: linhas, segmentos: linhas, proibido: linhas, ctas: linhas, pendencias: linhas,
    links: z.object({ site, instagram: site, linkedin: site, youtube: site }),
  }),
});

export async function salvarMarcaAction(clienteId: string, input: z.infer<typeof marcaEditada>): Promise<Result> {
  return run(async () => {
    await salvarMarca(id.parse(clienteId), marcaEditada.parse(input));
    return "Marca salva. O cliente já vê a versão nova.";
  });
}

const arquivoNovo = z.object({
  url: z.url().max(1000),
  nome: z.string().trim().min(1).max(200),
  tipo: z.string().max(120),
  tamanho: z.number().int().min(0),
  especie: z.enum(["logo", "documento", "material"]),
  fundo: z.enum(["claro", "escuro", "destaque"]).nullable(),
});

export async function enviarArquivosDaEquipe(clienteId: string, itens: z.infer<typeof arquivoNovo>[]): Promise<Result> {
  return run(async (autor) => {
    const c = id.parse(clienteId);
    const l = z.array(arquivoNovo).min(1).max(20).parse(itens);
    if (l.some((a) => !arquivoDoCliente(a.url, c, "arquivos"))) throw new ArtesError("Os arquivos precisam ser enviados por aqui.");
    await guardarArquivosDaEquipe(c, autor.autor_nome, l);
    return l.length === 1 ? "Arquivo guardado. O cliente já vê." : `${l.length} arquivos guardados. O cliente já vê.`;
  });
}

export async function excluirArquivoDaEquipe(arquivoId: number): Promise<Result> {
  return run(async () => {
    await tirarArquivoDaEquipe(z.number().int().positive().parse(arquivoId));
    return "Arquivo tirado da lista.";
  });
}

export async function salvarManuais(clienteId: string | null, itens: { titulo: string; texto: string }[]): Promise<Result> {
  return run(async () => {
    const l = z
      .array(z.object({ titulo: z.string().trim().min(2, "Dê um título ao manual.").max(200), texto: z.string().trim().min(1, "O manual está vazio.").max(200_000, "O texto é longo demais.") }))
      .min(1)
      .max(20)
      .parse(itens);
    await guardarManuais(clienteId === null ? null : id.parse(clienteId), l);
    return l.length === 1 ? "Manual guardado." : `${l.length} manuais guardados.`;
  });
}

export async function excluirManual(manualId: number): Promise<Result> {
  return run(async () => {
    await tirarManual(z.number().int().positive().parse(manualId));
    return "Manual excluído.";
  });
}
