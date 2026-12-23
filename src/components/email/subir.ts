import { upload } from "@vercel/blob/client";

/** Sobe uma imagem de e-mail e devolve o link público. */
export async function subirImagem(file: File): Promise<string> {
  if (!["image/png", "image/jpeg", "image/gif", "image/webp"].includes(file.type)) throw new Error("Use uma imagem PNG, JPG ou GIF.");
  if (file.size > 3 * 1024 * 1024) throw new Error("A imagem passa de 3 MB. Diminua antes, senão o e-mail demora a abrir.");
  const nome = file.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "-");
  const b = await upload(`email/${nome}`, file, { access: "public", handleUploadUrl: "/api/social/upload" });
  return b.url;
}
