"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { criarSenha, entrar, fecharSessao, quemE, type Cliente } from "@/lib/artes/acesso";
import { pedirSenhaNova } from "@/lib/artes/avisos";
import { MAX_ARQUIVO_BYTES, MAX_AUDIO_S } from "@/lib/artes/regras";
import { ArtesError, arquivoDoCliente, deixarRecado, guardarArquivos, responder, tirarArquivo } from "@/lib/artes/servico";

/** Ações da área do cliente. Quem é a pessoa sai sempre da sessão, nunca da tela. */
type Result = { ok: boolean; message: string };

async function run(fn: (quem: Cliente) => Promise<string>): Promise<Result> {
  const quem = await quemE();
  if (!quem) redirect("/artes/entrar");
  try {
    const message = await fn(quem);
    revalidatePath("/artes", "layout");
    return { ok: true, message };
  } catch (e) {
    if (e instanceof ArtesError) {
      revalidatePath("/artes", "layout");
      return { ok: false, message: e.message };
    }
    if (e instanceof z.ZodError) return { ok: false, message: e.issues[0]?.message ?? "Confira os campos." };
    console.error("[artes cliente]", e);
    return { ok: false, message: "Algo deu errado. Tente de novo." };
  }
}

const id = z.string().min(1).max(200);
const texto = z.string().trim().max(5000, "O texto passou de 5.000 caracteres.");
const audio = z.object({ url: z.url().max(1000), segundos: z.number().min(0).max(MAX_AUDIO_S + 5) }).nullable();

function confereAudio(quem: Cliente, a: z.infer<typeof audio>) {
  if (a && !arquivoDoCliente(a.url, quem.cliente.id, "audios")) throw new ArtesError("Grave o áudio de novo por aqui.");
  return a;
}

export async function aprovar(itens: { pecaId: string; versaoId: string }[]): Promise<Result> {
  return run(async (quem) => {
    const lista = z.array(z.object({ pecaId: id, versaoId: id })).min(1).max(60).parse(itens);
    let n = 0;
    for (const i of lista) {
      try {
        await responder(quem, { ...i, decisao: "aprovado" });
        n++;
      } catch (e) {
        if (!(e instanceof ArtesError) || lista.length === 1) throw e;
        throw new ArtesError(`${n === 0 ? "Nenhuma foi aprovada ainda" : n === 1 ? "1 foi aprovada" : `${n} foram aprovadas`}. ${e.message}`);
      }
    }
    return n === 1 ? "Arte aprovada. Obrigado!" : `${n} artes aprovadas. Obrigado!`;
  });
}

export async function pedirMudanca(d: { pecaId: string; versaoId: string; mudar: string; gostei: string; audio: { url: string; segundos: number } | null }): Promise<Result> {
  return run(async (quem) => {
    const l = z.object({ pecaId: id, versaoId: id, mudar: texto, gostei: texto, audio }).parse(d);
    if (!l.mudar && !l.audio) throw new ArtesError("Escreva ou grave o que precisa mudar.");
    await responder(quem, { pecaId: l.pecaId, versaoId: l.versaoId, decisao: "ajuste", texto: l.mudar, gostei: l.gostei, audio: confereAudio(quem, l.audio) });
    return "Pedido enviado. A arte volta para você quando estiver ajustada.";
  });
}

export async function mandarRecado(d: { pecaId: string; texto: string; audio: { url: string; segundos: number } | null }): Promise<Result> {
  return run(async (quem) => {
    const l = z.object({ pecaId: id, texto, audio }).parse(d);
    if (!l.texto && !l.audio) throw new ArtesError("Escreva ou grave o recado antes de enviar.");
    await deixarRecado(quem, l.pecaId, { texto: l.texto, audio: confereAudio(quem, l.audio) });
    return "Recado enviado.";
  });
}

export async function enviarArquivos(itens: { url: string; nome: string; tipo: string; tamanho: number }[]): Promise<Result> {
  return run(async (quem) => {
    const l = z
      .array(z.object({ url: z.url().max(1000), nome: z.string().trim().min(1).max(200), tipo: z.string().max(120), tamanho: z.number().int().min(0).max(MAX_ARQUIVO_BYTES) }))
      .min(1)
      .max(20, "São até 20 arquivos por vez.")
      .parse(itens);
    if (l.some((a) => !arquivoDoCliente(a.url, quem.cliente.id, "arquivos"))) throw new ArtesError("Envie o arquivo de novo por aqui.");
    await guardarArquivos(quem, l);
    return l.length === 1 ? "Arquivo enviado." : `${l.length} arquivos enviados.`;
  });
}

export async function excluirArquivo(arquivoId: number): Promise<Result> {
  return run(async (quem) => {
    await tirarArquivo(quem, z.number().int().positive().parse(arquivoId));
    return "Arquivo tirado da lista.";
  });
}

// ─── entrada ──────────────────────────────────────────────────────────────
type Estado = { erro?: string; ok?: boolean } | undefined;

export async function entrarAction(_: Estado, f: FormData): Promise<Estado> {
  const erro = await entrar(String(f.get("email") ?? "").slice(0, 320), String(f.get("senha") ?? "").slice(0, 200));
  if (erro) return { erro };
  redirect("/artes");
}

export async function sairAction() {
  await fecharSessao();
  redirect("/artes/entrar");
}

export async function esqueciAction(_: Estado, f: FormData): Promise<Estado> {
  const email = z.email().max(320).safeParse(String(f.get("email") ?? "").trim());
  if (!email.success) return { erro: "Confira o e-mail." };
  // depois da resposta: o tempo não conta quem tem cadastro
  after(() => pedirSenhaNova(email.data).catch((e) => console.error("[artes] senha", e instanceof Error ? e.message : e)));
  return { ok: true };
}

export async function senhaAction(token: string, _: Estado, f: FormData): Promise<Estado> {
  const senha = String(f.get("senha") ?? "");
  if (senha.length < 8) return { erro: "Use pelo menos 8 caracteres." };
  if (Buffer.byteLength(senha) > 72) return { erro: "A senha ficou longa demais." };
  if (senha !== String(f.get("repete") ?? "")) return { erro: "As duas senhas não são iguais." };
  if (!(await criarSenha(token, senha))) return { erro: "Este link já foi usado ou venceu. Peça outro." };
  redirect("/artes");
}
