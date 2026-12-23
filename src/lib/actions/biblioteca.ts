"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { devolver, editarArte, guardarArtes, levarParaOMes, salvarPublicacao, tirarArte } from "@/lib/artes/biblioteca";
import { redeDoLink, tipoDaMidia } from "@/lib/artes/regras";
import { ArtesError, type Autor } from "@/lib/artes/servico";

type Result = { ok: boolean; message: string };

async function run(fn: (autor: Autor) => Promise<string>): Promise<Result> {
  try {
    const s = await getSession();
    if (!s) throw new ArtesError("Sua sessão acabou. Entre de novo.");
    const message = await fn({ autor_nome: s.name?.trim() || s.email, autor_email: s.email });
    revalidatePath("/biblioteca");
    revalidatePath("/entregas", "layout");
    return { ok: true, message };
  } catch (e) {
    if (e instanceof ArtesError) return { ok: false, message: e.message };
    if (e instanceof z.ZodError) return { ok: false, message: e.issues[0]?.message ?? "Confira os campos." };
    console.error("[biblioteca]", e);
    return { ok: false, message: "Algo deu errado. Tente de novo." };
  }
}

const texto = z.string().min(1).max(200);
const numero = z.number().int().positive();
const campos = z.object({
  titulo: z.string().trim().min(1, "Dê um título para a arte.").max(200),
  linha: z.string().trim().max(80),
  rede: z.string().trim().min(1).max(80),
  formato: z.string().trim().min(1).max(80),
  legenda: z.string().trim().max(5000),
  cta: z.string().trim().max(300),
  nota: z.string().trim().max(600),
});
const novas = z
  .array(campos.extend({ arquivos: z.array(z.object({ url: z.url(), nome: z.string().max(300), tipo: z.string().max(100) })).min(1).max(20) }))
  .min(1)
  .max(20, "São até 20 artes por vez.");

export async function guardarNaBiblioteca(clienteId: string, artes: z.infer<typeof novas>): Promise<Result> {
  return run(async (autor) => {
    const l = novas.parse(artes);
    if (l.some((a) => a.arquivos.some((f) => !new URL(f.url).hostname.endsWith(".public.blob.vercel-storage.com")))) throw new ArtesError("Os arquivos precisam ser enviados por aqui.");
    await guardarArtes(texto.parse(clienteId), autor, l.map(({ arquivos, ...a }) => ({ ...a, midias: arquivos.map((f) => ({ url: f.url, nome: f.nome, tipo: tipoDaMidia(f.tipo, f.nome) })) })));
    return l.length === 1 ? "Arte guardada na Biblioteca." : `${l.length} artes guardadas na Biblioteca.`;
  });
}

export async function editarNaBiblioteca(id: number, d: z.infer<typeof campos>): Promise<Result> {
  return run(async () => {
    await editarArte(numero.parse(id), campos.parse(d));
    return "Arte atualizada.";
  });
}

export async function excluirDaBiblioteca(id: number): Promise<Result> {
  return run(async () => {
    await tirarArte(numero.parse(id));
    return "Arte excluída da Biblioteca.";
  });
}

export async function levarAoPlanejamento(id: number, destino: { vagaId: string } | { data: string }): Promise<Result> {
  return run(async (autor) => {
    const d = z.union([z.object({ vagaId: texto }), z.object({ data: z.iso.date("Escolha a data.") })]).parse(destino);
    const data = await levarParaOMes(numero.parse(id), d, autor);
    return `Arte no planejamento${data ? ` de ${data.split("-").reverse().slice(0, 2).join("/")}` : ""}. Ela espera o OK de vocês em Entregas, Aprovações.`;
  });
}

export async function devolverAoBanco(pecaId: string, versaoId: string): Promise<Result> {
  return run(async (autor) => {
    await devolver(texto.parse(pecaId), texto.parse(versaoId), autor);
    return "Arte guardada na Biblioteca. A data dela ficou aberta.";
  });
}

const link = (rede: "instagram" | "linkedin", nome: string) =>
  z.string().trim().max(1000).nullable().transform((v) => v || null).refine((v) => v === null || (/^https:\/\//.test(v) && redeDoLink(v) === rede), `Confira o link do ${nome}: precisa começar com https:// e ser do ${nome}.`);
const publicada = z.object({
  id: numero.nullable(),
  data: z.iso.date("Escolha a data."),
  titulo: z.string().trim().min(1, "Escreva o assunto do post.").max(200),
  linha: z.string().trim().max(80),
  formato: z.string().trim().max(80),
  instagram: link("instagram", "Instagram"),
  linkedin: link("linkedin", "LinkedIn"),
  curtidas: z.number().int().min(0).nullable(),
  comentarios: z.number().int().min(0).nullable(),
}).refine((d) => d.instagram || d.linkedin, "Cole o link de pelo menos uma rede.");

export async function registrarNoHistorico(clienteId: string, d: z.input<typeof publicada>): Promise<Result> {
  return run(async (autor) => {
    await salvarPublicacao(texto.parse(clienteId), publicada.parse(d), autor);
    return "Histórico atualizado.";
  });
}
