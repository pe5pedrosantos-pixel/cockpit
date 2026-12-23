"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { upload } from "@vercel/blob/client";
import { Download, Plus } from "lucide-react";
import { editarNaBiblioteca, excluirDaBiblioteca, guardarNaBiblioteca, levarAoPlanejamento, registrarNoHistorico } from "@/lib/actions/biblioteca";
import type { ArteGuardada, BibliotecaDados, Publicacao } from "@/lib/artes/biblioteca";
import { diaSemana, FORMATOS, nomeMes, REDES, somarMeses } from "@/lib/artes/regras";
import { Feedback, useAction } from "@/components/social/bits";
import { MediaGallery } from "@/components/social/media-gallery";
import { Seg } from "@/components/motion/seg";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Hero } from "@/components/ui/hero";
import { Input, Label, Select, Textarea } from "@/components/ui/input";

type Aba = "banco" | "historico";
type Avisa = ReturnType<typeof useAction>["setMsg"];
type Run = ReturnType<typeof useAction>["run"];
/** vaga que ainda não tem assunto: é a sugerida, para não apagar um tema já decidido */
const SEM_TEMA = /^(Arte \d+|Tema a definir)/;
const SEM_LINHA = "Sem linha";
const TIPOS = ["image/png", "image/jpeg", "image/webp", "image/gif", "video/mp4", "video/quicktime", "video/webm", "application/pdf"];
const curto = (mes: string) => nomeMes(mes).slice(0, 3);
const semExtensao = (n: string) => n.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();

/** Artes prontas guardadas e o que já saiu, cliente por cliente. */
export function Library({ dados, ver, hoje, uploadEnabled }: { dados: BibliotecaDados; ver: Aba; hoje: string; uploadEnabled: boolean }) {
  const [aba, setAba] = useState<Aba>(ver);
  const { pending, msg, setMsg, run } = useAction();
  const { atual, banco, publicadas } = dados;
  const noMes = publicadas.filter((p) => p.data.startsWith(hoje.slice(0, 7))).length;
  return (
    <>
      <Hero
        eyebrow="Biblioteca"
        title={atual.nome}
        detail={`${banco.length === 0 ? "Nenhuma arte guardada" : banco.length === 1 ? "1 arte pronta guardada" : `${banco.length} artes prontas guardadas`}, ${noMes} ${noMes === 1 ? "publicação" : "publicações"} em ${nomeMes(hoje.slice(0, 7)).split(" ")[0]}.`}
        actions={aba === "banco" ? <Guardar dados={dados} uploadEnabled={uploadEnabled} avisa={setMsg} /> : <Registrar dados={dados} hoje={hoje} avisa={setMsg} />}
      >
        <div className="mt-5 flex flex-wrap gap-3">
          <Seg label="Cliente">
            {dados.clientes.map((c) => <Link key={c.id} href={`/biblioteca?cliente=${c.id}&ver=${aba}`} aria-current={c.id === atual.id ? "page" : undefined}>{c.nome}</Link>)}
          </Seg>
          <Seg label="O que ver">
            <button type="button" aria-pressed={aba === "banco"} onClick={() => setAba("banco")}>Banco de artes prontas</button>
            <button type="button" aria-pressed={aba === "historico"} onClick={() => setAba("historico")}>Histórico de publicação</button>
          </Seg>
        </div>
      </Hero>
      <Feedback msg={msg} />
      {aba === "banco" ? <Banco dados={dados} hoje={hoje} pending={pending} run={run} avisa={setMsg} /> : <Historico dados={dados} hoje={hoje} avisa={setMsg} />}
    </>
  );
}

// ─── banco ────────────────────────────────────────────────────────────────

function Banco({ dados, hoje, pending, run, avisa }: { dados: BibliotecaDados; hoje: string; pending: boolean; run: Run; avisa: Avisa }) {
  const [linha, setLinha] = useState("");
  const usadas = [...new Set(dados.banco.map((b) => b.linha || SEM_LINHA))];
  const lista = dados.banco.filter((b) => !linha || (b.linha || SEM_LINHA) === linha);
  if (dados.banco.length === 0) return <p className="painel text-ink-muted">Guarde aqui as artes prontas que ainda não têm data. Quando precisar de uma, leve para o planejamento do mês.</p>;
  return (
    <>
      {usadas.length > 1 && (
        <Select className="w-auto self-start" value={linha} onChange={(e) => setLinha(e.target.value)} aria-label="Linha editorial">
          <option value="">Todas as linhas</option>
          {usadas.map((l) => <option key={l}>{l}</option>)}
        </Select>
      )}
      <div className="grid gap-3.5 lg:grid-cols-2">
        {lista.map((a) => <Arte key={a.id} a={a} dados={dados} hoje={hoje} pending={pending} run={run} avisa={avisa} />)}
      </div>
    </>
  );
}

function Arte({ a, dados, hoje, pending, run, avisa }: { a: ArteGuardada; dados: BibliotecaDados; hoje: string; pending: boolean; run: Run; avisa: Avisa }) {
  const [excluir, setExcluir] = useState(false);
  return (
    <article className="painel grid content-start gap-4 sm:grid-cols-[minmax(0,200px)_minmax(0,1fr)]">
      <MediaGallery size="sm" bg={null} title={a.titulo} media={a.midias.map((m, i) => ({ id: i, kind: m.tipo, url: m.url, name: m.nome ?? null, contentType: null, size: null, position: i, source: "artes" }))} />
      <div className="flex min-w-0 flex-col gap-3">
        <div>
          <p className="text-[14px] text-ink-muted">{[a.rede, a.formato].join(", ")}</p>
          <h2 className="titulo [overflow-wrap:anywhere]">{a.titulo}</h2>
          <div className="mt-1.5 flex flex-wrap gap-1.5"><Badge tone="primary">{a.linha || SEM_LINHA}</Badge>{!a.legenda && <Badge>Sem legenda</Badge>}</div>
        </div>
        {a.nota && <p className="rounded-[14px] bg-soft px-3.5 py-2.5 text-[14.5px] [overflow-wrap:anywhere]"><b>Antes de usar:</b> {a.nota}</p>}
        {a.legenda && (
          <details>
            <summary className="cursor-pointer text-[14.5px] font-semibold">Legenda</summary>
            <p className="mt-1.5 whitespace-pre-line text-[14.5px] text-ink-muted [overflow-wrap:anywhere]">{a.legenda}</p>
          </details>
        )}
        <div className="flex flex-wrap gap-2">
          <Levar a={a} dados={dados} hoje={hoje} pending={pending} run={run} />
          <Editar a={a} linhas={dados.linhas} avisa={avisa} />
          {a.midias[0] && <Button asChild variant="ghost" size="icon" className="h-11 w-11"><a href={a.midias[0].url} target="_blank" rel="noreferrer" aria-label={`Abrir o arquivo de ${a.titulo}`}><Download className="h-5 w-5" /></a></Button>}
          {excluir ? (
            <><Button variant="danger" disabled={pending} onClick={() => run(() => excluirDaBiblioteca(a.id))}>Excluir de vez</Button><Button variant="ghost" onClick={() => setExcluir(false)}>Não</Button></>
          ) : <Button variant="ghost" onClick={() => setExcluir(true)}>Excluir</Button>}
        </div>
      </div>
    </article>
  );
}

/** O cartão some do banco quando dá certo, então a mensagem fica na tela. */
function Levar({ a, dados, hoje, pending, run }: { a: ArteGuardada; dados: BibliotecaDados; hoje: string; pending: boolean; run: Run }) {
  const [open, setOpen] = useState(false);
  const [escolha, setVaga] = useState<string | null>(null);
  // a vaga escolhida pode ter sido ocupada enquanto a tela estava aberta
  const vaga = escolha === "" || dados.vagas.some((v) => v.id === escolha) ? escolha! : (dados.vagas.find((v) => SEM_TEMA.test(v.titulo))?.id ?? "");
  const [data, setData] = useState("");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button>Levar para o mês</Button></DialogTrigger>
      <DialogContent title="Levar para o mês" description="A arte sai do banco e espera o OK de vocês. O cliente só recebe depois.">
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); run(() => levarAoPlanejamento(a.id, vaga ? { vagaId: vaga } : { data }), () => setOpen(false)); }}>
          {dados.vagas.length > 0 && (
            <div>
              <Label htmlFor={`lv-${a.id}`}>Data do planejamento</Label>
              <Select id={`lv-${a.id}`} value={vaga} onChange={(e) => setVaga(e.target.value)}>
                {dados.vagas.map((v) => <option key={v.id} value={v.id}>{`${diaSemana(v.data)}: ${v.titulo}`}</option>)}
                <option value="">Outra data</option>
              </Select>
              {vaga && <p className="mt-1.5 text-[14.5px] text-ink-muted">O título e a legenda desta arte entram no lugar do que estava previsto nesta data.</p>}
            </div>
          )}
          {!vaga && <div><Label htmlFor={`ld-${a.id}`}>Publica em</Label><Input id={`ld-${a.id}`} type="date" required min={hoje} value={data} onChange={(e) => setData(e.target.value)} /></div>}
          <Button disabled={pending}>{pending ? "Levando" : "Levar"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const ler = (f: FormData) => {
  const v = (k: string) => String(f.get(k) ?? "");
  return { titulo: v("titulo"), linha: v("linha"), rede: v("rede"), formato: v("formato"), legenda: v("legenda"), cta: v("cta"), nota: v("nota") };
};

function Linha({ id, linhas, valor }: { id: string; linhas: string[]; valor?: string }) {
  return (
    <div>
      <Label htmlFor={id}>Linha editorial</Label>
      <Input id={id} name="linha" list={`${id}-l`} maxLength={80} defaultValue={valor} placeholder="Escolha ou escreva" />
      <datalist id={`${id}-l`}>{linhas.map((l) => <option key={l} value={l} />)}</datalist>
    </div>
  );
}

function RedeFormato({ id, a }: { id: string; a?: ArteGuardada }) {
  const com = (l: string[], x?: string) => (x && !l.includes(x) ? [x, ...l] : l);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div><Label htmlFor={`${id}-r`}>Rede</Label><Select id={`${id}-r`} name="rede" defaultValue={a?.rede}>{com(REDES, a?.rede).map((x) => <option key={x}>{x}</option>)}</Select></div>
      <div><Label htmlFor={`${id}-f`}>Formato</Label><Select id={`${id}-f`} name="formato" defaultValue={a?.formato}>{com(FORMATOS, a?.formato).map((x) => <option key={x}>{x}</option>)}</Select></div>
    </div>
  );
}

function Editar({ a, linhas, avisa }: { a: ArteGuardada; linhas: string[]; avisa: Avisa }) {
  const [open, setOpen] = useState(false);
  const { pending, msg, run } = useAction();
  const k = `ed-${a.id}`;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline">Editar</Button></DialogTrigger>
      <DialogContent side title="Editar arte" className="max-w-[34rem]">
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); run(() => editarNaBiblioteca(a.id, ler(f)), (r) => { if (r.ok) { setOpen(false); avisa({ ok: true, text: r.message }); } }); }}>
          <div><Label htmlFor={`${k}-t`}>Título</Label><Input id={`${k}-t`} name="titulo" required maxLength={200} defaultValue={a.titulo} /></div>
          <Linha id={`${k}-li`} linhas={linhas} valor={a.linha} />
          <RedeFormato id={k} a={a} />
          <div><Label htmlFor={`${k}-le`}>Legenda</Label><Textarea id={`${k}-le`} name="legenda" rows={10} maxLength={5000} defaultValue={a.legenda} /></div>
          <div><Label htmlFor={`${k}-c`}>Chamada (opcional)</Label><Input id={`${k}-c`} name="cta" maxLength={300} defaultValue={a.cta} /></div>
          <div><Label htmlFor={`${k}-n`}>O que conferir antes de usar (só a equipe vê)</Label><Textarea id={`${k}-n`} name="nota" rows={3} maxLength={600} defaultValue={a.nota} /></div>
          <Feedback msg={msg?.ok === false ? msg : null} />
          <Button disabled={pending}>{pending ? "Salvando" : "Salvar"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Guardar({ dados, uploadEnabled, avisa }: { dados: BibliotecaDados; uploadEnabled: boolean; avisa: Avisa }) {
  const [open, setOpen] = useState(false);
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [juntos, setJuntos] = useState(false);
  const [progresso, setProgresso] = useState<string | null>(null);
  const { pending, msg, setMsg, run } = useAction();
  const varias = arquivos.length > 1 && !juntos;

  async function enviar(f: FormData) {
    setMsg(null);
    if (arquivos.length > 20) return setMsg({ ok: false, text: "São até 20 arquivos por vez." });
    const enviados: { url: string; nome: string; tipo: string }[] = [];
    try {
      for (const [i, file] of arquivos.entries()) {
        const rotulo = arquivos.length > 1 ? `Enviando ${i + 1} de ${arquivos.length}` : "Enviando";
        setProgresso(rotulo);
        const nome = file.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "-");
        const blob = await upload(`social/biblioteca/${nome}`, file, {
          access: "public", handleUploadUrl: "/api/social/upload", multipart: file.size > 20 * 1024 * 1024,
          onUploadProgress: ({ percentage }) => setProgresso(`${rotulo}: ${Math.round(percentage)}%`),
        });
        enviados.push({ url: blob.url, nome: file.name, tipo: blob.contentType ?? file.type });
      }
    } catch (e) {
      setProgresso(null);
      return setMsg({ ok: false, text: e instanceof Error && e.message ? `Falha no envio: ${e.message}` : "Falha no envio." });
    }
    setProgresso(null);
    const c = ler(f);
    run(
      () => guardarNaBiblioteca(dados.atual.id, varias ? enviados.map((a) => ({ ...c, titulo: semExtensao(a.nome), arquivos: [a] })) : [{ ...c, arquivos: enviados }]),
      (r) => { if (r.ok) { setArquivos([]); setJuntos(false); setOpen(false); avisa({ ok: true, text: r.message }); } }
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><Plus className="h-4 w-4" /> Guardar artes</Button></DialogTrigger>
      <DialogContent side title="Guardar artes" description={`Ficam no banco de ${dados.atual.nome}. O cliente não vê.`} className="max-w-[34rem]">
        {!uploadEnabled ? <p className="text-ink-muted">Para enviar arquivos, conecte o Blob ao projeto na Vercel.</p> : (
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void enviar(new FormData(e.currentTarget)); }}>
            <div>
              <Label htmlFor="gd-a">Arquivos</Label>
              <input id="gd-a" type="file" multiple required accept={TIPOS.join(",")} className="block w-full text-[14.5px]"
                onChange={(e) => setArquivos([...(e.target.files ?? [])].sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { numeric: true })))} />
              {arquivos.length > 1 && (
                <>
                  <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-2 text-[14.5px]"><input type="checkbox" className="h-5 w-5" checked={juntos} onChange={(e) => setJuntos(e.target.checked)} /> São os slides de um carrossel só</label>
                  <ol className="list-decimal pl-5 text-[14px] text-ink-muted">{arquivos.map((a) => <li key={a.name} className="[overflow-wrap:anywhere]">{a.name}</li>)}</ol>
                </>
              )}
            </div>
            {varias ? <p className="rounded-[14px] bg-soft px-3.5 py-2.5 text-[14.5px]">Serão {arquivos.length} artes, com o nome do arquivo como título. Depois é só editar a legenda de cada uma.</p> : (
              <div><Label htmlFor="gd-t">Título</Label><Input id="gd-t" name="titulo" required maxLength={200} /></div>
            )}
            <Linha id="gd-l" linhas={dados.linhas} />
            <RedeFormato id="gd" />
            {!varias && <div><Label htmlFor="gd-le">Legenda (pode ficar para depois)</Label><Textarea id="gd-le" name="legenda" rows={6} maxLength={5000} /></div>}
            <Feedback msg={msg?.ok === false ? msg : null} />
            <Button disabled={pending || progresso !== null}>{progresso ?? (pending ? "Salvando" : "Guardar")}</Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ─── histórico ────────────────────────────────────────────────────────────

function Historico({ dados, hoje, avisa }: { dados: BibliotecaDados; hoje: string; avisa: Avisa }) {
  const { publicadas, linhas } = dados;
  const mesAtual = hoje.slice(0, 7);
  const meses = Array.from({ length: 6 }, (_, i) => somarMeses(mesAtual, i - 5));
  const todos = useMemo(() => [...new Set(publicadas.map((p) => p.data.slice(0, 7)))], [publicadas]);
  const [mes, setMes] = useState(todos.includes(mesAtual) ? mesAtual : (todos[0] ?? mesAtual));
  const [linha, setLinha] = useState<string | null>(null);
  const de = (m: string, l?: string) => publicadas.filter((p) => p.data.startsWith(m) && (l === undefined || (p.linha || SEM_LINHA) === l));
  const naTabela = [...linhas, SEM_LINHA].filter((l) => l !== SEM_LINHA || meses.some((m) => de(m, l).length > 0));
  const pico = Math.max(1, ...meses.flatMap((m) => naTabela.map((l) => de(m, l).length)));
  const lista = de(mes, linha ?? undefined);

  if (publicadas.length === 0) return <p className="painel text-ink-muted">Nenhuma publicação registrada ainda. Use o botão Registrar publicação.</p>;
  const escolhe = (m: string, l: string | null) => { setMes(m); setLinha(l); };
  const total = (nome: string, conta: (m: string) => number) => (
    <tr className="border-t border-border">
      <th scope="row" className="sticky left-0 bg-paper py-2 pr-4 text-left font-semibold">{nome}</th>
      {meses.map((m) => <td key={m} className="px-1 py-2 text-center tabular-nums">{conta(m)}</td>)}
    </tr>
  );
  return (
    <>
      <section className="painel">
        <h2>Quantos posts saíram, por mês e por linha</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] border-collapse text-[15px]">
            <thead><tr>
              <th className="sticky left-0 bg-paper pr-4 text-left font-semibold text-ink-muted">Linha editorial</th>
              {meses.map((m) => <th key={m} className="p-1"><button type="button" aria-pressed={mes === m && !linha} onClick={() => escolhe(m, null)} className="h-11 w-full cursor-pointer rounded-xl font-bold capitalize hover:bg-soft aria-pressed:bg-navy aria-pressed:text-on-navy" aria-label={`Ver ${nomeMes(m)}`}>{curto(m)}</button></th>)}
            </tr></thead>
            <tbody>
              {naTabela.map((l) => (
                <tr key={l}>
                  <th scope="row" className="sticky left-0 bg-paper py-1 pr-4 text-left font-medium">{l}</th>
                  {meses.map((m) => {
                    const n = de(m, l).length;
                    return (
                      <td key={m} className="p-1">
                        {n === 0 ? <span className="grid h-11 place-items-center text-ink-faint">0</span> : (
                          <button type="button" aria-pressed={mes === m && linha === l} aria-label={`${l} em ${nomeMes(m)}: ${n}`} onClick={() => escolhe(m, l)}
                            className="h-11 w-full cursor-pointer rounded-xl font-bold tabular-nums outline-offset-2 aria-pressed:outline-3 aria-pressed:outline-ink"
                            style={{ background: `color-mix(in srgb, var(--c) ${Math.round(25 + (75 * n) / pico)}%, var(--paper))`, color: n / pico > 0.3 ? "var(--ct)" : "var(--ink)" }}>{n}</button>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {total("Total de posts", (m) => de(m).length)}
              {total("No Instagram", (m) => de(m).filter((p) => p.instagram).length)}
              {total("No LinkedIn", (m) => de(m).filter((p) => p.linkedin).length)}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[14.5px] text-ink-muted">O mesmo post nas duas redes conta uma vez no total. Vagas de emprego não entram.{dados.atual.id !== "pedrosantos" && " As curtidas são as do Instagram."}</p>
      </section>
      <section className="painel">
        <div className="lin mb-3 items-center">
          <h2 className="!mb-0 first-letter:uppercase">{nomeMes(mes)}{linha ? `, ${linha}` : ""}</h2>
          <div className="flex flex-wrap items-center gap-2">
            {linha && <Button variant="ghost" onClick={() => setLinha(null)}>Ver o mês todo</Button>}
            {todos.length > 1 && <Select className="w-auto" value={mes} onChange={(e) => escolhe(e.target.value, null)} aria-label="Mês">{[...new Set([mes, ...todos])].sort().reverse().map((m) => <option key={m} value={m}>{nomeMes(m)}</option>)}</Select>}
          </div>
        </div>
        {lista.length === 0 ? <p className="text-ink-muted">Nada saiu neste mês.</p> : (
          <ul>{lista.map((p) => <Item key={`${p.id}-${p.instagram}-${p.linkedin}-${p.titulo}`} p={p} dados={dados} hoje={hoje} avisa={avisa} />)}</ul>
        )}
      </section>
    </>
  );
}

function Item({ p, dados, hoje, avisa }: { p: Publicacao; dados: BibliotecaDados; hoje: string; avisa: Avisa }) {
  const numeros = [p.curtidas !== null && `${p.curtidas} ${p.curtidas === 1 ? "curtida" : "curtidas"}`, p.comentarios ? `${p.comentarios} ${p.comentarios === 1 ? "comentário" : "comentários"}` : false].filter(Boolean).join(", ");
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border py-3 first:border-0">
      <span className="w-[4.5rem] shrink-0 text-[14.5px] font-semibold tabular-nums">{diaSemana(p.data)}</span>
      <span className="min-w-[14rem] flex-1">
        <b className="block font-semibold [overflow-wrap:anywhere]">{p.titulo}</b>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14.5px] text-ink-muted"><Badge tone={p.linha ? "primary" : "default"}>{p.linha || SEM_LINHA}</Badge>{[p.formato, numeros].filter(Boolean).join(", ")}</span>
      </span>
      <span className="flex flex-wrap gap-1">
        {p.instagram && <Button asChild size="sm" variant="outline"><a href={p.instagram} target="_blank" rel="noreferrer">Instagram</a></Button>}
        {p.linkedin && <Button asChild size="sm" variant="outline"><a href={p.linkedin} target="_blank" rel="noreferrer">LinkedIn</a></Button>}
        <Registrar dados={dados} hoje={hoje} base={p} avisa={avisa} />
      </span>
    </li>
  );
}

function Registrar({ dados, hoje, base, avisa }: { dados: BibliotecaDados; hoje: string; base?: Publicacao; avisa: Avisa }) {
  const [open, setOpen] = useState(false);
  const { pending, msg, run } = useAction();
  const k = base ? `rg-${base.id ?? base.instagram ?? base.linkedin ?? base.titulo}` : "rg";
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{base ? <Button size="sm" variant="ghost">Editar</Button> : <Button><Plus className="h-4 w-4" /> Registrar publicação</Button>}</DialogTrigger>
      <DialogContent side title={base ? "Editar publicação" : "Registrar publicação"} className="max-w-[34rem]">
        <form className="flex flex-col gap-4" onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const v = (n: string) => String(f.get(n) ?? "");
          run(() => registrarNoHistorico(dados.atual.id, { id: base?.id ?? null, data: v("data"), titulo: v("titulo"), linha: v("linha"), formato: v("formato"), instagram: v("instagram"), linkedin: v("linkedin"), curtidas: base?.curtidas ?? null, comentarios: base?.comentarios ?? null }), (r) => { if (r.ok) { setOpen(false); avisa({ ok: true, text: r.message }); } });
        }}>
          <div><Label htmlFor={`${k}-t`}>Assunto</Label><Input id={`${k}-t`} name="titulo" required maxLength={200} defaultValue={base?.titulo} /></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><Label htmlFor={`${k}-d`}>Saiu em</Label><Input id={`${k}-d`} name="data" type="date" required max={hoje} defaultValue={base?.data ?? hoje} /></div>
            <div><Label htmlFor={`${k}-f`}>Formato</Label><Input id={`${k}-f`} name="formato" maxLength={80} defaultValue={base?.formato} placeholder="Carrossel, Reels, imagem" /></div>
          </div>
          <Linha id={`${k}-l`} linhas={dados.linhas} valor={base?.linha} />
          <div><Label htmlFor={`${k}-i`}>Link no Instagram</Label><Input id={`${k}-i`} name="instagram" type="url" placeholder="https://" defaultValue={base?.instagram ?? ""} /></div>
          <div><Label htmlFor={`${k}-k`}>Link no LinkedIn</Label><Input id={`${k}-k`} name="linkedin" type="url" placeholder="https://" defaultValue={base?.linkedin ?? ""} /></div>
          <Feedback msg={msg?.ok === false ? msg : null} />
          <Button disabled={pending}>{pending ? "Salvando" : "Salvar"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
