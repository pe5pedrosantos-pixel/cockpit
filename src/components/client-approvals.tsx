"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { upload } from "@vercel/blob/client";
import { Plus } from "lucide-react";
import { aprovarParaCliente, enviarParaAprovacao, lembrarAgora, marcarPublicada, pedirAjusteInterno } from "@/lib/actions/artes";
import { devolverAoBanco } from "@/lib/actions/biblioteca";
import type { Entrega, PainelArtes } from "@/lib/artes/servico";
import { FORMATOS, REDES } from "@/lib/artes/regras";
import { Feedback, useAction } from "@/components/social/bits";
import { MediaGallery } from "@/components/social/media-gallery";
import type { MediaData } from "@/components/social/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Hero } from "@/components/ui/hero";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Seg } from "@/components/motion/seg";
import { cn } from "@/lib/utils";

type Aba = "fazer" | "interna" | "ajuste" | "cliente" | "aprovadas";

const ABAS: { key: Aba; label: string; status: string[]; vazio: string }[] = [
  { key: "fazer", label: "A fazer", status: ["novo"], vazio: "Nenhuma arte na fila para criar." },
  { key: "interna", label: "Seu OK", status: ["revisao_interna"], vazio: "Nenhuma arte esperando a aprovação de vocês." },
  { key: "ajuste", label: "Para ajustar", status: ["ajuste", "producao"], vazio: "Nada para ajustar." },
  { key: "cliente", label: "Com o cliente", status: ["aprovacao"], vazio: "Nenhuma arte com o cliente agora." },
  { key: "aprovadas", label: "Aprovadas", status: ["aprovado", "publicado"], vazio: "Nenhuma arte aprovada pelo cliente ainda." },
];

const dias = (de: string, ate: string) => Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);
const dm = (iso: string) => iso.slice(0, 10).split("-").reverse().slice(0, 2).join("/");
const quando = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function prazo(data: string | null | undefined, hoje: string) {
  if (!data) return { texto: "Sem data", urgente: false };
  const n = dias(hoje, data.slice(0, 10));
  if (n < 0) return { texto: `Data passou (${dm(data)})`, urgente: true };
  if (n === 0) return { texto: "Sai hoje", urgente: true };
  if (n === 1) return { texto: "Sai amanhã", urgente: true };
  return { texto: `Sai em ${n} dias, ${dm(data)}`, urgente: n <= 3 };
}

/** Aprovação interna, o que está com cada cliente e o que ele respondeu. */
export function ClientApprovals({ painel, hoje, uploadEnabled }: { painel: PainelArtes; hoje: string; uploadEnabled: boolean }) {
  const [cliente, setCliente] = useState("");
  const [aba, setAba] = useState<Aba>("interna");
  const { pending, msg, run } = useAction();

  const doCliente = useMemo(
    () =>
      painel.entregas
        .filter((e) => !cliente || e.cliente_id === cliente)
        .sort((a, b) => (a.data_pub ?? "9999").localeCompare(b.data_pub ?? "9999")),
    [painel, cliente]
  );
  const da = (k: Aba) => doCliente.filter((e) => ABAS.find((a) => a.key === k)!.status.includes(e.status) && (k !== "ajuste" || e.status === "ajuste" || e.versao));
  const lista = da(aba);
  const interna = da("interna");
  const prontas = interna.filter((e) => e.versao);
  const atual = ABAS.find((a) => a.key === aba)!;

  return (
    <>
      <Hero
        eyebrow="Aprovações dos clientes"
        title={interna.length === 0 ? "Nada esperando vocês" : `${interna.length} ${interna.length === 1 ? "arte espera" : "artes esperam"} o seu OK`}
        detail={`${da("cliente").length} com o cliente, ${da("ajuste").length} para ajustar.`}
        actions={
          <>
            <Select className="w-auto" value={cliente} onChange={(e) => setCliente(e.target.value)} aria-label="Cliente">
              <option value="">Todos os clientes</option>
              {painel.clientes.map((c) => (
                <option key={c.id} value={c.id}>{c.nome}</option>
              ))}
            </Select>
            <Button asChild variant="outline">
              <Link href={`/entregas/marcas${cliente ? `?cliente=${cliente}` : ""}`}>Marcas e arquivos</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/entregas/avisos">Avisos e acessos</Link>
            </Button>
            <EnviarArte painel={painel} uploadEnabled={uploadEnabled} />
          </>
        }
      >
        <div className="mt-5">
          <Seg label="Etapa">
            {ABAS.map((a) => (
              <button key={a.key} type="button" aria-pressed={aba === a.key} onClick={() => setAba(a.key)}>
                {a.label} {da(a.key).length > 0 && <span className="tabular-nums opacity-70">{da(a.key).length}</span>}
              </button>
            ))}
          </Seg>
        </div>
      </Hero>

      <Feedback msg={msg} />

      {aba === "interna" && prontas.length > 1 && (
        <div className="painel flex flex-wrap items-center justify-between gap-3">
          <p>Já conferiu todas? Aprove de uma vez e elas vão para o cliente.</p>
          <Button
            disabled={pending}
            onClick={() => run(() => aprovarParaCliente(prontas.map((e) => ({ entregaId: e.id, versaoId: e.versao!.id }))))}
          >
            Aprovar as {prontas.length}
          </Button>
        </div>
      )}

      {lista.length === 0 ? (
        <p className="painel text-ink-muted">{atual.vazio}</p>
      ) : (
        <div className="grid gap-3.5 lg:grid-cols-2">
          {lista.map((e) => (
            <Cartao key={`${e.id}-${e.versao?.id ?? ""}-${e.status}`} e={e} painel={painel} hoje={hoje} uploadEnabled={uploadEnabled} pending={pending} run={run} />
          ))}
        </div>
      )}
    </>
  );
}

function Cartao({ e, painel, hoje, uploadEnabled, pending, run }: {
  e: Entrega;
  painel: PainelArtes;
  hoje: string;
  uploadEnabled: boolean;
  // a ação fica na tela, porque o cartão muda de aba quando dá certo
  pending: boolean;
  run: ReturnType<typeof useAction>["run"];
}) {
  const [ajustando, setAjustando] = useState(false);
  const [texto, setTexto] = useState("");
  const [link, setLink] = useState("");
  const p = prazo(e.data_pub, hoje);
  const cliente = painel.clientes.find((c) => c.id === e.cliente_id)?.nome ?? e.cliente_id;
  const media: MediaData[] = (e.versao?.midias ?? []).map((m, i) => ({
    id: i,
    kind: m.tipo,
    url: m.url,
    name: m.nome ?? null,
    contentType: null,
    size: null,
    position: i,
    source: "artes",
  }));

  return (
    <article className="painel grid content-start gap-4 sm:grid-cols-[minmax(0,200px)_minmax(0,1fr)]">
      <MediaGallery media={media} title={e.titulo} bg={null} size="sm" />
      <div className="flex min-w-0 flex-col gap-3">
        <div>
          <p className="text-[14px] text-ink-muted">{[cliente, e.rede, e.formato].filter(Boolean).join(", ")}</p>
          <h2 className="titulo [overflow-wrap:anywhere]">{e.titulo}</h2>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {e.status === "publicado" ? <Badge tone="success">Publicada</Badge> : <Badge tone={p.urgente ? "warning" : "default"}>{p.texto}</Badge>}
            {e.versao && <Badge>Versão {e.versao.n}</Badge>}
          </div>
        </div>

        {e.status === "novo" && e.briefing && (
          <details>
            <summary className="cursor-pointer text-[14.5px] font-semibold">Briefing</summary>
            <p className="mt-1.5 whitespace-pre-line text-[14.5px] text-ink-muted [overflow-wrap:anywhere]">{e.briefing}</p>
          </details>
        )}
        {e.legenda && (
          <details>
            <summary className="cursor-pointer text-[14.5px] font-semibold">Legenda</summary>
            <p className="mt-1.5 whitespace-pre-line text-[14.5px] text-ink-muted [overflow-wrap:anywhere]">{e.legenda}</p>
          </details>
        )}

        {e.comentarios.length > 0 && (
          <ul className="flex flex-col gap-2">
            {e.comentarios.slice(-4).map((c) => (
              <li key={c.id} className="rounded-[14px] bg-soft px-3.5 py-2.5 text-[14.5px]">
                <p className="text-[13px] text-ink-muted">
                  {c.do_cliente ? "Cliente, " : ""}{c.autor || "Equipe"}, {quando(c.criado_em)}
                </p>
                {c.audio_url && <audio controls preload="none" src={c.audio_url} className="mt-1.5 h-10 w-full" />}
                {c.transcricao && <p className="mt-1 text-ink-muted">Transcrição automática: {c.transcricao}</p>}
                {c.gostei && <p className="mt-1"><b>Gostou:</b> {c.gostei}</p>}
                {c.texto && <p className="mt-1 whitespace-pre-line [overflow-wrap:anywhere]">{c.gostei ? <b>Mudar: </b> : null}{c.texto}</p>}
              </li>
            ))}
          </ul>
        )}

        {e.status === "aprovacao" && (
          <p className="text-[14.5px] text-ink-muted">
            Esperando o cliente{e.aval?.em ? ` desde ${quando(e.aval.em)}` : ""}
            {e.aval?.por ? `, com o OK de ${e.aval.por}` : ""}.
            {e.ultimo_aviso_em ? ` Último e-mail em ${quando(e.ultimo_aviso_em)}.` : ""}
          </p>
        )}
        {e.status === "aprovacao" && (
          <Button variant="outline" className="self-start" disabled={pending} onClick={() => run(() => lembrarAgora(e.cliente_id, e.id))}>
            Lembrar o cliente agora
          </Button>
        )}
        {(e.status === "aprovado" || e.status === "publicado") && e.decisao && (
          <p className="text-[14.5px] text-money">
            Aprovada{e.decisao.por ? ` por ${e.decisao.por}` : ""}{e.decisao.em ? `, ${quando(e.decisao.em)}` : ""}
          </p>
        )}

        {e.status === "revisao_interna" && e.versao && !ajustando && (
          <div className="flex flex-wrap gap-2">
            <Button disabled={pending} onClick={() => run(() => aprovarParaCliente([{ entregaId: e.id, versaoId: e.versao!.id }]))}>
              {pending ? "Enviando" : "Aprovar e mandar ao cliente"}
            </Button>
            <Button variant="outline" disabled={pending} onClick={() => setAjustando(true)}>Pedir ajuste</Button>
            {!e.cliente_viu && <Button variant="ghost" disabled={pending} onClick={() => run(() => devolverAoBanco(e.id, e.versao!.id))}>Guardar na Biblioteca</Button>}
          </div>
        )}
        {ajustando && e.versao && (
          <div className="flex flex-col gap-2">
            <Textarea autoFocus rows={3} value={texto} onChange={(x) => setTexto(x.target.value)} placeholder="O que precisa mudar antes de ir ao cliente" aria-label="O que precisa mudar" />
            <div className="flex gap-2">
              <Button disabled={pending || !texto.trim()} onClick={() => run(() => pedirAjusteInterno(e.id, e.versao!.id, texto))}>Registrar ajuste</Button>
              <Button variant="ghost" onClick={() => setAjustando(false)}>Cancelar</Button>
            </div>
          </div>
        )}
        {(e.status === "novo" || e.status === "ajuste" || e.status === "producao") && <EnviarArte painel={painel} uploadEnabled={uploadEnabled} base={e} />}
        {e.status === "aprovado" && (
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(x) => {
              x.preventDefault();
              run(() => marcarPublicada(e.id, link));
            }}
          >
            <Input className="min-w-0 flex-1" type="url" value={link} onChange={(x) => setLink(x.target.value)} placeholder="Link do post, se tiver" aria-label="Link da publicação" />
            <Button variant="outline" disabled={pending}>Marcar como publicada</Button>
          </form>
        )}
      </div>
    </article>
  );
}

function EnviarArte({ painel, uploadEnabled, base }: { painel: PainelArtes; uploadEnabled: boolean; base?: Entrega }) {
  const [open, setOpen] = useState(false);
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [progresso, setProgresso] = useState<string | null>(null);
  const { pending, msg, setMsg, run } = useAction();
  const form = useRef<HTMLFormElement>(null);
  const ocupado = pending || progresso !== null;

  async function enviar(f: FormData) {
    setMsg(null);
    const enviados: { url: string; nome: string; tipo: string }[] = [];
    try {
      for (const [i, file] of arquivos.entries()) {
        const rotulo = arquivos.length > 1 ? `${i + 1} de ${arquivos.length}` : "Enviando";
        setProgresso(`${rotulo}: 0%`);
        const nome = file.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "-");
        const blob = await upload(`social/entregas/${nome}`, file, {
          access: "public",
          handleUploadUrl: "/api/social/upload",
          multipart: file.size > 20 * 1024 * 1024,
          onUploadProgress: ({ percentage }) => setProgresso(`${rotulo}: ${Math.round(percentage)}%`),
        });
        enviados.push({ url: blob.url, nome: file.name, tipo: blob.contentType ?? file.type });
      }
    } catch (e) {
      setProgresso(null);
      return setMsg({ ok: false, text: e instanceof Error && e.message ? `Falha no envio: ${e.message}` : "Falha no envio." });
    }
    setProgresso(null);
    const v = (k: string) => String(f.get(k) ?? "");
    run(
      () =>
        enviarParaAprovacao({
          entrega_id: base?.id,
          cliente_id: base?.cliente_id ?? v("cliente"),
          titulo: v("titulo"),
          rede: v("rede"),
          formato: v("formato"),
          data_pub: v("data"),
          legenda: v("legenda"),
          cta: v("cta"),
          arquivos: enviados,
        }),
      (r) => {
        if (!r.ok) return;
        setArquivos([]);
        setOpen(false);
      }
    );
  }

  const com = (lista: string[], atual?: string | null) => (atual && !lista.includes(atual) ? [atual, ...lista] : lista);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={base ? "outline" : undefined} className={cn(base && "self-start")}>
          {!base && <Plus className="h-4 w-4" />}
          {base?.versao ? "Enviar nova versão" : base ? "Enviar a arte pronta" : "Enviar arte"}
        </Button>
      </DialogTrigger>
      <DialogContent
        side
        title={base?.versao ? "Nova versão" : "Enviar arte"}
        description="Ela entra na aprovação interna. O cliente só recebe depois do OK de vocês."
        className="max-w-[34rem]"
      >
        {!uploadEnabled ? (
          <p className="text-ink-muted">Para enviar arquivos, conecte o Blob ao projeto na Vercel (Storage, Create, Blob).</p>
        ) : (
          <form
            ref={form}
            className="flex flex-col gap-4"
            onSubmit={(x) => {
              x.preventDefault();
              void enviar(new FormData(x.currentTarget));
            }}
          >
            {!base && (
              <div>
                <Label htmlFor="ea-cliente">Cliente</Label>
                <Select id="ea-cliente" name="cliente" required defaultValue="">
                  <option value="" disabled>Escolha</option>
                  {painel.clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </Select>
              </div>
            )}
            <div>
              <Label htmlFor="ea-titulo">Título</Label>
              <Input id="ea-titulo" name="titulo" required maxLength={200} defaultValue={base?.titulo} />
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <Label htmlFor="ea-rede">Rede</Label>
                <Select id="ea-rede" name="rede" defaultValue={base?.rede ?? REDES[0]}>
                  {com(REDES, base?.rede).map((r) => <option key={r}>{r}</option>)}
                </Select>
              </div>
              <div>
                <Label htmlFor="ea-formato">Formato</Label>
                <Select id="ea-formato" name="formato" defaultValue={base?.formato ?? FORMATOS[0]}>
                  {com(FORMATOS, base?.formato).map((r) => <option key={r}>{r}</option>)}
                </Select>
              </div>
              <div>
                <Label htmlFor="ea-data">Publica em</Label>
                <Input id="ea-data" name="data" type="date" required defaultValue={base?.data_pub?.slice(0, 10)} />
              </div>
            </div>
            <div>
              <Label htmlFor="ea-legenda">Legenda</Label>
              <Textarea id="ea-legenda" name="legenda" rows={6} maxLength={5000} defaultValue={base?.legenda ?? ""} />
            </div>
            <div>
              <Label htmlFor="ea-cta">Chamada (opcional)</Label>
              <Input id="ea-cta" name="cta" maxLength={300} defaultValue={base?.cta ?? ""} />
            </div>
            <div>
              <Label htmlFor="ea-arquivos">Arquivos, na ordem dos slides</Label>
              <input
                id="ea-arquivos"
                type="file"
                multiple
                required
                accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/quicktime,video/webm,application/pdf"
                onChange={(x) => setArquivos(Array.from(x.target.files ?? []).sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { numeric: true })))}
                className="block w-full text-[14.5px]"
              />
              {arquivos.length > 0 && (
                <ol className="mt-2 list-decimal pl-5 text-[14px] text-ink-muted">
                  {arquivos.map((a) => <li key={a.name} className="[overflow-wrap:anywhere]">{a.name}</li>)}
                </ol>
              )}
            </div>
            <Feedback msg={msg} />
            <Button disabled={ocupado}>{progresso ?? (pending ? "Salvando" : "Mandar para aprovação interna")}</Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
