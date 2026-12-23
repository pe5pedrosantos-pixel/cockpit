"use client";

import { useRef, useState } from "react";
import { upload } from "@vercel/blob/client";
import { Download, Trash2 } from "lucide-react";
import { enviarArquivos, excluirArquivo } from "@/lib/actions/artes-cliente";
import { dataHora, MAX_ARQUIVO_BYTES, TIPOS_DE_ARQUIVO } from "@/lib/artes/regras";
import { Feedback, useAction } from "@/components/social/bits";
import { Button } from "@/components/ui/button";
import { Hero } from "@/components/ui/hero";

interface Arquivo { id: number; nome: string; url: string; tipo: string; tamanho: number | null; autor: string; meu: boolean; em: string }

const peso = (b: number | null) => (b === null ? "" : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1).replace(".", ",")} MB`);
const ext = (n: string) => (n.includes(".") ? n.split(".").pop()!.slice(0, 4).toUpperCase() : "ARQ");

export function Arquivos({ arquivos, clienteId, ligado }: { arquivos: Arquivo[]; clienteId: string; ligado: boolean }) {
  const { pending, msg, setMsg, run } = useAction();
  const [sobe, setSobe] = useState("");
  const [em, setEm] = useState(false);
  const [tirar, setTirar] = useState<number | null>(null);
  const campo = useRef<HTMLInputElement>(null);

  const mandar = (fs: File[]) => {
    if (fs.length === 0 || pending) return;
    if (fs.length > 20) return setMsg({ ok: false, text: "São até 20 arquivos por vez." });
    const ruim = fs.find((f) => !TIPOS_DE_ARQUIVO.includes(f.type) || f.size > MAX_ARQUIVO_BYTES);
    if (ruim) return setMsg({ ok: false, text: ruim.size > MAX_ARQUIVO_BYTES ? `“${ruim.name}” passa de 200 MB.` : `“${ruim.name}” não é um tipo aceito. Use imagem, vídeo, PDF, Word, PowerPoint, Excel ou ZIP.` });
    run(async () => {
      const prontos: { url: string; nome: string; tipo: string; tamanho: number }[] = [];
      let falha = "";
      for (const [i, f] of fs.entries()) {
        try {
          const { url } = await upload(`cliente/${clienteId}/arquivos/${f.name.normalize("NFD").replace(/[^\w.-]+/g, "-").slice(-80)}`, f, {
            access: "public",
            handleUploadUrl: "/api/artes/upload",
            contentType: f.type,
            multipart: f.size > 8 * 1024 * 1024,
            onUploadProgress: (e) => setSobe(`${fs.length > 1 ? `Arquivo ${i + 1} de ${fs.length}, ` : ""}${Math.round(e.percentage)}%`),
          });
          prontos.push({ url, nome: f.name.slice(-200), tipo: f.type, tamanho: f.size });
        } catch {
          falha = f.name;
          break;
        }
      }
      setSobe("");
      const r = prontos.length ? await enviarArquivos(prontos) : { ok: true, message: "" };
      return falha ? { ok: false, message: `“${falha}” não subiu. ${prontos.length ? "Os anteriores foram. " : ""}Tente de novo.` } : r;
    });
  };

  return (
    <div className="page">
      <Hero eyebrow="Arquivos" title="Fotos, logos e materiais" detail="Mande aqui o que quer ver nas próximas artes. Tudo da sua marca fica guardado neste lugar." />
      <Feedback msg={msg} />
      {ligado && (
        <section
          className="solta"
          data-on={em ? 1 : undefined}
          onDragOver={(e) => { e.preventDefault(); setEm(true); }}
          onDragLeave={() => setEm(false)}
          onDrop={(e) => { e.preventDefault(); setEm(false); mandar([...e.dataTransfer.files]); }}
        >
          <p className="min-w-0"><b className="block text-[19px] tracking-[-0.02em]">{sobe ? `Enviando. ${sobe}` : "Mande seus arquivos"}</b><span className="text-ink-muted">Escolha ou solte aqui: imagem, vídeo, PDF, Office ou ZIP, até 200 MB cada.</span></p>
          <Button size="lg" disabled={pending} onClick={() => campo.current?.click()}>Escolher arquivos</Button>
          <input ref={campo} type="file" multiple hidden accept={TIPOS_DE_ARQUIVO.join(",")} onChange={(e) => { mandar([...(e.target.files ?? [])]); e.target.value = ""; }} />
        </section>
      )}
      <section className="painel">
        {arquivos.length === 0 ? (
          <p className="text-ink-muted">Nenhum arquivo ainda.</p>
        ) : (
          <ul>
            {arquivos.map((a) => (
              <li key={a.id} className="arq">
                <span className="mini" aria-hidden>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {/^image\/(png|jpe?g|webp|gif)$/.test(a.tipo) ? <img src={a.url} alt="" loading="lazy" /> : ext(a.nome)}
                </span>
                <span className="min-w-0"><b className="block [overflow-wrap:anywhere]">{a.nome}</b><span className="text-[15px] text-ink-muted">{[a.autor, dataHora(a.em), peso(a.tamanho)].filter(Boolean).join(", ")}</span></span>
                <span className="flex gap-1">
                  {tirar === a.id ? (
                    <><Button size="sm" variant="danger" disabled={pending} onClick={() => run(() => excluirArquivo(a.id), () => setTirar(null))}>Tirar</Button><Button size="sm" variant="ghost" onClick={() => setTirar(null)}>Não</Button></>
                  ) : (
                    <>
                      {a.meu && <button type="button" className="grid h-11 w-11 cursor-pointer place-items-center rounded-xl text-ink-muted hover:bg-soft hover:text-ink" aria-label={`Tirar ${a.nome}`} onClick={() => setTirar(a.id)}><Trash2 className="h-5 w-5" /></button>}
                      <a href={a.url} download={a.nome} target="_blank" rel="noreferrer" className="grid h-11 w-11 place-items-center rounded-xl text-ink-muted hover:bg-soft hover:text-ink" aria-label={`Baixar ${a.nome}`}><Download className="h-5 w-5" /></a>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
