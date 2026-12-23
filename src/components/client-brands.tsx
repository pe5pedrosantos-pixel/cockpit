"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { upload } from "@vercel/blob/client";
import { Download, Plus, Trash2 } from "lucide-react";
import { enviarArquivosDaEquipe, excluirArquivoDaEquipe, excluirManual, salvarManuais, salvarMarcaAction } from "@/lib/actions/artes";
import type { MarcasDaEquipe } from "@/lib/artes/servico";
import { MAX_ARQUIVO_BYTES, TIPOS_DE_ARQUIVO } from "@/lib/artes/regras";
import { Feedback, useAction } from "@/components/social/bits";
import { Seg } from "@/components/motion/seg";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Hero } from "@/components/ui/hero";
import { Input, Label, Select, Textarea } from "@/components/ui/input";

const quando = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const peso = (b: number | null) => (b === null ? "" : b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1).replace(".", ",")} MB`);
const ESPECIE: Record<string, string> = { logo: "Logo", documento: "Documento da marca", material: "Material" };

/** A marca e os arquivos de cada cliente, do lado da equipe. */
export function ClientBrands({ dados, uploadEnabled }: { dados: MarcasDaEquipe; uploadEnabled: boolean }) {
  const { atual, arquivos } = dados;
  const [aba, setAba] = useState<"arquivos" | "marca" | "manuais">("arquivos");
  const acao = useAction();
  const doCliente = arquivos.filter((a) => a.doCliente).length;
  return (
    <>
      <Hero
        eyebrow="Marcas e arquivos"
        title={atual.nome}
        detail={doCliente === 0 ? "O cliente ainda não mandou arquivos." : doCliente === 1 ? "1 arquivo mandado pelo cliente." : `${doCliente} arquivos mandados pelo cliente.`}
      >
        <div className="mt-5 flex flex-wrap gap-3">
          <Seg label="Cliente">
            {dados.clientes.map((c) => <Link key={c.id} href={`/entregas/marcas?cliente=${c.id}`} aria-current={c.id === atual.id ? "page" : undefined}>{c.nome}</Link>)}
          </Seg>
          <Seg label="O que ver">
            {(["arquivos", "marca", "manuais"] as const).map((k) => <button key={k} type="button" aria-pressed={aba === k} onClick={() => setAba(k)}>{{ arquivos: "Arquivos", marca: "Editar marca", manuais: "Manuais" }[k]}</button>)}
          </Seg>
        </div>
      </Hero>
      <Feedback msg={acao.msg} />
      {aba === "arquivos" && <Arquivos dados={dados} uploadEnabled={uploadEnabled} acao={acao} />}
      {/* fica montada para não perder o que foi digitado ao trocar de aba */}
      <div hidden={aba !== "marca"}><EditarMarca atual={atual} acao={acao} /></div>
      {aba === "manuais" && <Manuais dados={dados} acao={acao} />}
    </>
  );
}

type Acao = ReturnType<typeof useAction>;

function Arquivos({ dados, uploadEnabled, acao }: { dados: MarcasDaEquipe; uploadEnabled: boolean; acao: Acao }) {
  const { pending, run, setMsg } = acao;
  const [especie, setEspecie] = useState<"logo" | "documento" | "material">("logo");
  const [fundo, setFundo] = useState<"claro" | "escuro" | "destaque">("claro");
  const [sobe, setSobe] = useState("");
  const [tirar, setTirar] = useState<number | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const id = dados.atual.id;

  const mandar = (fs: File[]) => {
    if (fs.length === 0) return;
    if (fs.length > 20) return setMsg({ ok: false, text: "São até 20 arquivos por vez." });
    const ruim = fs.find((f) => !TIPOS_DE_ARQUIVO.includes(f.type) || f.size > MAX_ARQUIVO_BYTES || (especie === "logo" && !f.type.startsWith("image/")));
    if (ruim) return setMsg({ ok: false, text: especie === "logo" && !ruim.type.startsWith("image/") ? `“${ruim.name}” não é imagem. Logo pode ser SVG, PNG ou JPG.` : `“${ruim.name}” não é um tipo aceito ou passa de 200 MB.` });
    run(async () => {
      const l = [];
      try {
        for (const f of fs) {
          const { url } = await upload(`cliente/${id}/arquivos/${f.name.normalize("NFD").replace(/[^\w.-]+/g, "-").slice(-80)}`, f, {
            access: "public", handleUploadUrl: "/api/social/upload", contentType: f.type, multipart: f.size > 8 * 1024 * 1024,
            onUploadProgress: (e) => setSobe(`${f.name}, ${Math.round(e.percentage)}%`),
          });
          l.push({ url, nome: f.name.slice(-200), tipo: f.type, tamanho: f.size, especie, fundo: especie === "logo" ? fundo : null });
        }
      } catch {
        setSobe("");
        return { ok: false, message: "O envio falhou. Nada foi guardado, tente de novo." };
      }
      setSobe("");
      return enviarArquivosDaEquipe(id, l);
    });
  };

  return (
    <>
      {uploadEnabled && (
        <section className="painel flex flex-wrap items-end gap-3">
          <div><Label htmlFor="mb-esp">O que é</Label><Select id="mb-esp" value={especie} onChange={(e) => setEspecie(e.target.value as typeof especie)}>{Object.entries(ESPECIE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></div>
          {especie === "logo" && <div><Label htmlFor="mb-fundo">Fundo em que vai</Label><Select id="mb-fundo" value={fundo} onChange={(e) => setFundo(e.target.value as typeof fundo)}><option value="claro">Claro</option><option value="escuro">Escuro</option><option value="destaque">Cor da marca</option></Select></div>}
          <Button disabled={pending} onClick={() => campo.current?.click()}><Plus className="h-4 w-4" /> Enviar arquivos</Button>
          <p className="self-center text-ink-muted">{sobe || "O cliente vê tudo o que você enviar aqui."}</p>
          <input ref={campo} type="file" multiple hidden accept={TIPOS_DE_ARQUIVO.join(",")} onChange={(e) => { mandar([...(e.target.files ?? [])]); e.target.value = ""; }} />
        </section>
      )}
      <section className="painel">
        {dados.arquivos.length === 0 ? <p className="text-ink-muted">Nenhum arquivo ainda.</p> : (
          <ul>
            {dados.arquivos.map((a) => (
              <li key={a.id} className="grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-3.5 border-t border-border py-2.5 first:border-0">
                <span aria-hidden className={`grid h-14 w-14 place-items-center overflow-hidden rounded-[14px] text-[13px] font-bold ${a.especie === "logo" && a.fundo === "escuro" ? "bg-[#15161a] text-white" : "bg-soft text-ink-muted"}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {/^image\/(png|jpe?g|webp|gif|svg)/.test(a.tipo) ? <img src={a.url} alt="" loading="lazy" className={a.especie === "logo" ? "max-h-full max-w-full p-1.5" : "h-full w-full object-cover"} /> : (a.nome.split(".").pop() ?? "").slice(0, 4).toUpperCase()}
                </span>
                <span className="min-w-0">
                  <b className="block [overflow-wrap:anywhere]">{a.nome}</b>
                  <span className="flex flex-wrap items-center gap-x-2 text-[14.5px] text-ink-muted">{a.doCliente ? <Badge tone="primary">Do cliente</Badge> : <Badge>{ESPECIE[a.especie] ?? "Material"}</Badge>}{[a.autor, quando(a.em), peso(a.tamanho)].filter(Boolean).join(", ")}</span>
                </span>
                <span className="flex gap-1">
                  {tirar === a.id ? (
                    <><Button size="sm" variant="danger" disabled={pending} onClick={() => run(() => excluirArquivoDaEquipe(a.id), () => setTirar(null))}>Tirar</Button><Button size="sm" variant="ghost" onClick={() => setTirar(null)}>Não</Button></>
                  ) : (
                    <><button type="button" className="grid h-11 w-11 cursor-pointer place-items-center rounded-xl text-ink-muted hover:bg-soft hover:text-ink" aria-label={`Tirar ${a.nome}`} onClick={() => setTirar(a.id)}><Trash2 className="h-5 w-5" /></button>
                      <a href={a.url} target="_blank" rel="noreferrer" className="grid h-11 w-11 place-items-center rounded-xl text-ink-muted hover:bg-soft hover:text-ink" aria-label={`Abrir ${a.nome}`}><Download className="h-5 w-5" /></a></>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/** Regras e manuais que só a equipe lê. Aceita texto colado ou arquivos .md e .txt. */
function Manuais({ dados, acao }: { dados: MarcasDaEquipe; acao: Acao }) {
  const { pending, run, setMsg } = acao;
  const [edita, setEdita] = useState<{ titulo: string; texto: string } | null>(null);
  const [todas, setTodas] = useState(false);
  const [tirar, setTirar] = useState<number | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const alvo = todas ? null : dados.atual.id;

  const ler = (fs: File[]) => {
    if (fs.length === 0) return;
    if (fs.some((f) => !/\.(md|txt)$/i.test(f.name) || f.size > 400_000)) return setMsg({ ok: false, text: "Use arquivos de texto .md ou .txt, até 400 KB." });
    run(async () => salvarManuais(alvo, await Promise.all(fs.map(async (f) => ({ titulo: f.name.replace(/\.(md|txt)$/i, ""), texto: await f.text() })))));
  };

  return (
    <section className="painel">
      <div className="lin mb-3 items-center">
        <h2 className="!mb-0">Manuais e regras, só para a equipe</h2>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-[14.5px]"><input type="checkbox" className="h-5 w-5" checked={todas} onChange={(e) => setTodas(e.target.checked)} /> Vale para todas as marcas</label>
          <Button variant="outline" disabled={pending} onClick={() => campo.current?.click()}>Enviar .md ou .txt</Button>
          <Button disabled={pending} onClick={() => setEdita({ titulo: "", texto: "" })}><Plus className="h-4 w-4" /> Escrever</Button>
          <input ref={campo} type="file" multiple hidden accept=".md,.txt,text/plain,text/markdown" aria-label="Arquivos de manual" onChange={(e) => { ler([...(e.target.files ?? [])]); e.target.value = ""; }} />
        </div>
      </div>
      {edita && (
        <form className="mb-4 flex flex-col gap-3 rounded-[18px] bg-soft p-4" onSubmit={(e) => { e.preventDefault(); run(() => salvarManuais(alvo, [edita]), (r) => r.ok && setEdita(null)); }}>
          <div><Label htmlFor="mn-t">Título</Label><Input id="mn-t" required maxLength={200} value={edita.titulo} onChange={(e) => setEdita({ ...edita, titulo: e.target.value })} /></div>
          <div><Label htmlFor="mn-x">Texto</Label><Textarea id="mn-x" required rows={14} value={edita.texto} onChange={(e) => setEdita({ ...edita, texto: e.target.value })} /></div>
          <p className="text-[14.5px] text-ink-muted">Se já existe um com o mesmo título, o texto novo entra no lugar.</p>
          <div className="flex gap-2"><Button disabled={pending}>Guardar</Button><Button type="button" variant="ghost" onClick={() => setEdita(null)}>Cancelar</Button></div>
        </form>
      )}
      {dados.manuais.length === 0 ? <p className="text-ink-muted">Nenhum manual guardado.</p> : dados.manuais.map((m) => (
        <details key={m.id} className="border-t border-border py-3 first-of-type:border-0">
          <summary className="cursor-pointer py-1 font-semibold">{m.titulo}{m.deTodas && <Badge className="ml-2">Todas as marcas</Badge>}</summary>
          <div className="my-2 flex gap-2">
            <Button size="sm" variant="outline" onClick={() => { setTodas(m.deTodas); setEdita({ titulo: m.titulo, texto: m.texto }); }}>Editar</Button>
            {tirar === m.id ? <><Button size="sm" variant="danger" disabled={pending} onClick={() => run(() => excluirManual(m.id), () => setTirar(null))}>Excluir de vez</Button><Button size="sm" variant="ghost" onClick={() => setTirar(null)}>Não</Button></> : <Button size="sm" variant="ghost" onClick={() => setTirar(m.id)}>Excluir</Button>}
          </div>
          <p className="max-w-[75ch] whitespace-pre-line [overflow-wrap:anywhere]">{m.texto}</p>
        </details>
      ))}
    </section>
  );
}

const linhas = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
const TEXTOS = [["tagline", "Frase da marca", 1], ["publico", "Com quem fala", 3], ["tom", "Como a marca fala", 4]] as const;
const LISTAS = [["pilares", "Sobre o que falamos"]] as const;
const INTERNAS = [["segmentos", "Segmentos"], ["redes", "Redes"], ["formatos", "Formatos"], ["proibido", "Não pode"], ["ctas", "Chamadas que usamos"], ["pendencias", "Pendências"]] as const;

function EditarMarca({ atual, acao }: { atual: MarcasDaEquipe["atual"]; acao: Acao }) {
  const m = atual.marca;
  const chave = useRef(0);
  const com = <T,>(l: T[]) => l.map((x) => ({ ...x, k: chave.current++ }));
  const [cores, setCores] = useState(() => com(m.cores));
  const [fontes, setFontes] = useState(() => com(m.fontes));

  const salvar = (f: FormData) => {
    const v = (k: string) => String(f.get(k) ?? "");
    const l = (k: string) => linhas(v(k));
    acao.run(() =>
      salvarMarcaAction(atual.id, {
        nome: v("nome"),
        cor: v("cor"),
        marca: {
          tagline: v("tagline"), descricao: v("descricao"), publico: v("publico"), tom: v("tom"), assinatura: v("assinatura"),
          pilares: l("pilares"), segmentos: l("segmentos"), redes: l("redes"), formatos: l("formatos"), proibido: l("proibido"), ctas: l("ctas"), pendencias: l("pendencias"),
          links: { site: v("site").trim(), instagram: v("instagram").trim(), linkedin: v("linkedin").trim(), youtube: v("youtube").trim() },
          cores: cores.map(({ hex, nome, uso }) => ({ hex, nome, uso })),
          fontes: fontes.map(({ nome, uso }) => ({ nome, uso })),
        },
      }), () => window.scrollTo({ top: 0, behavior: "smooth" }));
  };
  const lista = (k: (typeof LISTAS | typeof INTERNAS)[number][0], nome: string) => (
    <div key={k}><Label htmlFor={`mb-${k}`}>{nome}, um por linha</Label><Textarea id={`mb-${k}`} name={k} rows={Math.max(3, m[k].length + 1)} defaultValue={m[k].join("\n")} /></div>
  );

  return (
    <form className="flex flex-col gap-3.5" onSubmit={(e) => { e.preventDefault(); salvar(new FormData(e.currentTarget)); }}>
      <section className="painel flex flex-col gap-4">
        <h2 className="!mb-0">O que o cliente vê</h2>
        <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
          <div><Label htmlFor="mb-nome">Nome</Label><Input id="mb-nome" name="nome" required maxLength={80} defaultValue={atual.nome} /></div>
          <div><Label htmlFor="mb-cor">Cor da capa</Label><Input id="mb-cor" name="cor" type="color" className="p-1.5" defaultValue={atual.cor} /></div>
        </div>
        {TEXTOS.map(([k, nome, r]) => (
          <div key={k}><Label htmlFor={`mb-${k}`}>{nome}</Label>{r === 1 ? <Input id={`mb-${k}`} name={k} maxLength={300} defaultValue={m[k]} /> : <Textarea id={`mb-${k}`} name={k} rows={r} maxLength={4000} defaultValue={m[k]} />}</div>
        ))}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-[14px] font-semibold text-ink-muted">Cores</legend>
          {cores.map((c, i) => {
            const muda = (d: Partial<typeof c>) => setCores((l) => l.map((x) => (x.k === c.k ? { ...x, ...d } : x)));
            return (
              <div key={c.k} className="grid grid-cols-[52px_1fr_44px] gap-2 sm:grid-cols-[52px_110px_1fr_2fr_44px]">
                <Input type="color" className="p-1.5" aria-label={`Cor ${i + 1}`} value={/^#[0-9a-f]{6}$/i.test(c.hex) ? c.hex : "#000000"} onChange={(e) => muda({ hex: e.target.value.toUpperCase() })} />
                <Input aria-label={`Código da cor ${i + 1}`} value={c.hex} maxLength={7} onChange={(e) => muda({ hex: e.target.value })} />
                <button type="button" className="grid h-11 cursor-pointer place-items-center rounded-xl text-ink-muted hover:bg-soft sm:order-last" aria-label={`Tirar a cor ${c.nome || i + 1}`} onClick={() => setCores((l) => l.filter((x) => x.k !== c.k))}><Trash2 className="h-5 w-5" /></button>
                <Input className="col-span-3 sm:col-span-1" aria-label={`Nome da cor ${i + 1}`} placeholder="Nome" value={c.nome} onChange={(e) => muda({ nome: e.target.value })} />
                <Input className="col-span-3 sm:col-span-1" aria-label={`Uso da cor ${i + 1}`} placeholder="Onde usar" value={c.uso} onChange={(e) => muda({ uso: e.target.value })} />
              </div>
            );
          })}
          <Button type="button" variant="subtle" className="self-start" onClick={() => setCores((l) => [...l, { hex: "#000000", nome: "", uso: "", k: chave.current++ }])}><Plus className="h-4 w-4" /> Cor</Button>
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-[14px] font-semibold text-ink-muted">Letras</legend>
          {fontes.map((c, i) => {
            const muda = (d: Partial<typeof c>) => setFontes((l) => l.map((x) => (x.k === c.k ? { ...x, ...d } : x)));
            return (
              <div key={c.k} className="grid grid-cols-[1fr_44px] gap-2 sm:grid-cols-[1fr_2fr_44px]">
                <Input aria-label={`Nome da letra ${i + 1}`} placeholder="Nome" value={c.nome} onChange={(e) => muda({ nome: e.target.value })} />
                <button type="button" className="grid h-11 cursor-pointer place-items-center rounded-xl text-ink-muted hover:bg-soft sm:order-last" aria-label={`Tirar a letra ${c.nome || i + 1}`} onClick={() => setFontes((l) => l.filter((x) => x.k !== c.k))}><Trash2 className="h-5 w-5" /></button>
                <Input className="col-span-2 sm:col-span-1" aria-label={`Uso da letra ${i + 1}`} placeholder="Onde usar" value={c.uso} onChange={(e) => muda({ uso: e.target.value })} />
              </div>
            );
          })}
          <Button type="button" variant="subtle" className="self-start" onClick={() => setFontes((l) => [...l, { nome: "", uso: "", k: chave.current++ }])}><Plus className="h-4 w-4" /> Letra</Button>
        </fieldset>
        <div>{LISTAS.map(([k, n]) => lista(k, n))}</div>
        <div className="grid gap-4 md:grid-cols-2">
          {(["site", "instagram", "linkedin", "youtube"] as const).map((k) => <div key={k}><Label htmlFor={`mb-l-${k}`}>{{ site: "Site", instagram: "Instagram", linkedin: "LinkedIn", youtube: "YouTube" }[k]}</Label><Input id={`mb-l-${k}`} name={k} type="url" placeholder="https://" defaultValue={m.links[k] ?? ""} /></div>)}
        </div>
      </section>
      <section className="painel flex flex-col gap-4">
        <h2 className="!mb-0">Só a equipe vê</h2>
        <div><Label htmlFor="mb-desc">Quem é a empresa</Label><Textarea id="mb-desc" name="descricao" rows={4} maxLength={4000} defaultValue={m.descricao} /></div>
        <div><Label htmlFor="mb-ass">Assinatura das artes</Label><Input id="mb-ass" name="assinatura" maxLength={300} defaultValue={m.assinatura} /></div>
        <div className="grid gap-4 md:grid-cols-2">{INTERNAS.map(([k, n]) => lista(k, n))}</div>
      </section>
      <Button size="lg" className="self-start" disabled={acao.pending}>{acao.pending ? "Salvando" : "Salvar marca"}</Button>
    </form>
  );
}
