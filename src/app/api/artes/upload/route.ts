import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { quemE } from "@/lib/artes/acesso";
import { MAX_ARQUIVO_BYTES, MAX_AUDIO_BYTES, TIPOS_DE_ARQUIVO, TIPOS_DE_AUDIO } from "@/lib/artes/regras";

/** Autoriza o cliente a mandar áudio e arquivo, só na pasta dele. */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const quem = await quemE();
  if (!quem) return NextResponse.json({ error: "Entre de novo para enviar." }, { status: 401 });
  if (!process.env.BLOB_READ_WRITE_TOKEN) return NextResponse.json({ error: "O envio de arquivos está fora do ar." }, { status: 503 });
  try {
    const body = (await request.json()) as HandleUploadBody;
    return NextResponse.json(
      await handleUpload({
        body,
        request,
        onBeforeGenerateToken: async (pathname) => {
          const audio = pathname.startsWith(`cliente/${quem.cliente.id}/audios/`);
          if ((!audio && !pathname.startsWith(`cliente/${quem.cliente.id}/arquivos/`)) || pathname.includes("..")) throw new Error("Caminho inválido");
          return {
            allowedContentTypes: audio ? TIPOS_DE_AUDIO : TIPOS_DE_ARQUIVO,
            maximumSizeInBytes: audio ? MAX_AUDIO_BYTES : MAX_ARQUIVO_BYTES,
            addRandomSuffix: true,
          };
        },
      })
    );
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Falha no envio" }, { status: 400 });
  }
}
