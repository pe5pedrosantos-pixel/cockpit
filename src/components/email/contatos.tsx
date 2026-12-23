"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bookmark, Download, Search, Upload, UserPlus } from "lucide-react";
import { Feedback, useAction } from "@/components/social/bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { apagarContatos, buscarContatos, importarContatos, mudarSituacao, mudarVarios, salvarContato, trazerDoCockpit } from "@/lib/actions/email";
import type { EmContact } from "@/lib/db/schema";
import { adivinhaColuna, COLUNAS, lerArquivo, lerTabela, montarLinhas, type Coluna } from "@/lib/email/importar";
import { AREAS_ATUACAO, ENTRADAS, nomeEntrada, nomeRelacao, nomeSenioridade, RELACOES, SENIORIDADES, STATUS_CONTATO, UFS, type Regra } from "@/lib/email/tipos";
import { Filtros, type Valores } from "./filtros";
import { Vazio } from "./partes";
import { SegmentoDialog } from "./segmentos";

type Dados = { linhas: EmContact[]; total: number; ativos: number; paginas: number };
type Situacao = "ativo" | "fora" | "todos";

export function Contatos({ brandId, doPedro, admin, vazia, valores }: { brandId: number; doPedro: boolean; admin: boolean; vazia: boolean; valores: Valores }) {
  const [regras, setRegras] = useState<Regra[]>([]);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<Situacao>("todos");
  const [pagina, setPagina] = useState(1);
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState("");
  const [marcados, setMarcados] = useState<Set<number>>(new Set());
  const [ficha, setFicha] = useState<EmContact | "novo" | null>(null);
  const [importando, setImportando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [volta, setVolta] = useState(0);
  const { pending, msg, run } = useAction();

  useEffect(() => {
    let vale = true;
    const t = setTimeout(() => {
      buscarContatos({ brandId, regras, q, status, pagina }).then(
        (r) => {
          if (!vale) return;
          setErro(r.ok ? "" : r.message);
          if (r.data) setDados(r.data);
        },
        () => vale && setErro("Não deu para buscar. Tente de novo.")
      );
    }, q ? 250 : 0);
    return () => {
      vale = false;
      clearTimeout(t);
    };
  }, [brandId, regras, q, status, pagina, volta]);

  const recarrega = useCallback(() => (setMarcados(new Set()), setVolta((v) => v + 1)), []);
  const filtra = (r: Regra[]) => (setRegras(r), setPagina(1), setMarcados(new Set()));
  const linhas = dados?.linhas ?? [];
  const todos = linhas.length > 0 && linhas.every((c) => marcados.has(c.id));
  const marca = (id: number) => {
    const n = new Set(marcados);
    if (!n.delete(id)) n.add(id);
    setMarcados(n);
  };

  const acoes = (
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => setImportando(true)}><Upload className="h-4 w-4" /> Importar planilha</Button>
      <Button variant="outline" onClick={() => setFicha("novo")}><UserPlus className="h-4 w-4" /> Adicionar</Button>
      {doPedro && (
        <Button variant="outline" disabled={pending} onClick={() => run(() => trazerDoCockpit(brandId), recarrega)}>
          <Download className="h-4 w-4" /> {pending ? "Trazendo" : "Trazer do livro e do funil"}
        </Button>
      )}
    </div>
  );

  return (
    <>
      <Feedback msg={msg} />
      {vazia ? (
        <Vazio titulo="A base está vazia" acao={acoes}>
          {doPedro ? "Os compradores do livro e os leads do seu funil já estão no cockpit: traga com um clique. " : ""}
          Entre aqui só com quem conhece a marca. Lista comprada derruba a conta de envio.
        </Vazio>
      ) : (
        <>
          {acoes}
          <section className="painel flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-ink-muted" />
                <Input className="pl-10" value={q} onChange={(e) => (setQ(e.target.value), setPagina(1))} placeholder="Nome, e-mail ou empresa" aria-label="Procurar contato" maxLength={120} />
              </div>
              <Select className="w-auto" aria-label="Situação" value={status} onChange={(e) => (setStatus(e.target.value as Situacao), setPagina(1))}>
                <option value="todos">Todos</option>
                <option value="ativo">Podem receber</option>
                <option value="fora">Não recebem mais</option>
              </Select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Filtros regras={regras} setRegras={filtra} valores={valores} />
              {regras.length > 0 && <Button variant="ghost" size="sm" onClick={() => setSalvando(true)}><Bookmark className="h-4 w-4" /> Salvar como segmento</Button>}
            </div>
            <p className="text-[15px] text-ink-muted" aria-live="polite">
              {erro || (dados ? `${dados.total} ${dados.total === 1 ? "contato" : "contatos"}, ${dados.ativos} ${dados.ativos === 1 ? "pode" : "podem"} receber` : "Buscando")}
            </p>
            {marcados.size > 0 && <Varios brandId={brandId} ids={[...marcados]} admin={admin} valores={valores} feito={recarrega} />}
            {linhas.length > 0 && (
              <div>
                <label className="flex min-h-11 cursor-pointer items-center gap-3.5 px-2 text-[14.5px] font-semibold text-ink-muted">
                  <input type="checkbox" className="h-[18px] w-[18px] accent-[var(--c)]" checked={todos} onChange={() => setMarcados(todos ? new Set() : new Set(linhas.map((c) => c.id)))} />
                  Selecionar os {linhas.length} desta página
                </label>
                <ul className="divide-y divide-border">
                  {linhas.map((c) => (
                    <li key={c.id} className="flex items-center gap-3.5 px-2">
                      <input type="checkbox" className="h-[18px] w-[18px] shrink-0 accent-[var(--c)]" aria-label={`Selecionar ${c.name ?? c.email}`} checked={marcados.has(c.id)} onChange={() => marca(c.id)} />
                      <button type="button" onClick={() => setFicha(c)} className="grid min-w-0 flex-1 cursor-pointer gap-x-5 gap-y-1 py-3 text-left hover:opacity-75 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.2fr)] md:items-center">
                        <span className="min-w-0">
                          <b className="block truncate">{c.name || c.email}</b>
                          {c.name && <span className="block truncate text-[14.5px] text-ink-muted">{c.email}</span>}
                        </span>
                        <span className="min-w-0 text-[14.5px] text-ink-muted">
                          <span className="block truncate">{[c.organization, nomeSenioridade(c.seniority)].filter(Boolean).join(", ") || "Sem empresa e nível"}</span>
                          <span className="block truncate">{[c.city, c.uf].filter(Boolean).join(", ") || "Sem local"}</span>
                        </span>
                        <span className="flex flex-wrap gap-1.5">
                          {c.status !== "ativo" && <Badge tone="danger">{STATUS_CONTATO[c.status]}</Badge>}
                          {c.relation && <Badge tone="primary">{nomeRelacao(c.relation)}</Badge>}
                          {c.area && <Badge>{c.area}</Badge>}
                          {c.tags.slice(0, 3).map((t) => <Badge key={t} tone="outline">{t}</Badge>)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {dados && dados.paginas > 1 && (
              <div className="flex items-center justify-between gap-3">
                <Button variant="outline" size="sm" disabled={pagina <= 1} onClick={() => (setPagina(pagina - 1), setMarcados(new Set()))}>Anterior</Button>
                <span className="text-[15px] text-ink-muted">Página {pagina} de {dados.paginas}</span>
                <Button variant="outline" size="sm" disabled={pagina >= dados.paginas} onClick={() => (setPagina(pagina + 1), setMarcados(new Set()))}>Próxima</Button>
              </div>
            )}
          </section>
        </>
      )}
      <datalist id="areas-atuacao">{[...new Set([...(valores.area ?? []).map((v) => v.valor), ...AREAS_ATUACAO])].map((a) => <option key={a} value={a} />)}</datalist>
      {ficha && <Ficha key={ficha === "novo" ? "novo" : ficha.id} brandId={brandId} c={ficha === "novo" ? null : ficha} fechar={(mudou) => (setFicha(null), mudou && recarrega())} />}
      {importando && <Importar brandId={brandId} fechar={(mudou) => (setImportando(false), mudou && recarrega())} />}
      {salvando && <SegmentoDialog brandId={brandId} valores={valores} inicial={{ name: "", regras }} fechar={() => setSalvando(false)} />}
    </>
  );
}

function Varios({ brandId, ids, admin, valores, feito }: { brandId: number; ids: number[]; admin: boolean; valores: Valores; feito: () => void }) {
  const [campo, setCampo] = useState("uf");
  const [valor, setValor] = useState("");
  const [certeza, setCerteza] = useState(false);
  const { pending, msg, run } = useAction();
  const lista: Record<string, [string, string][]> = {
    uf: Object.entries(UFS),
    seniority: SENIORIDADES.map((s) => [s.key, s.nome]),
    relation: RELACOES.map((s) => [s.key, s.nome]),
  };
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-area/10 p-4">
      <p className="font-bold">{ids.length} {ids.length === 1 ? "selecionado" : "selecionados"}</p>
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <Label htmlFor="vr-campo">Preencher</Label>
          <Select id="vr-campo" value={campo} onChange={(e) => (setCampo(e.target.value), setValor(""))}>
            <option value="uf">Estado</option>
            <option value="area">Área de atuação</option>
            <option value="seniority">Senioridade</option>
            <option value="relation">Relação</option>
            <option value="tag">Etiqueta nova</option>
          </Select>
        </div>
        <div className="min-w-[200px] flex-1">
          <Label htmlFor="vr-valor">Com</Label>
          {lista[campo] ? (
            <Select id="vr-valor" value={valor} onChange={(e) => setValor(e.target.value)}>
              <option value="">Escolha</option>
              {lista[campo].map(([k, n]) => <option key={k} value={k}>{n}</option>)}
            </Select>
          ) : (
            <Input id="vr-valor" value={valor} onChange={(e) => setValor(e.target.value)} list={campo === "area" ? "areas-atuacao" : "etiquetas"} maxLength={campo === "tag" ? 40 : 80} />
          )}
          <datalist id="etiquetas">{(valores.tag ?? []).map((t) => <option key={t.valor} value={t.valor} />)}</datalist>
        </div>
        <Button disabled={pending || !valor.trim()} onClick={() => run(() => mudarVarios({ brandId, ids, mudar: { [campo]: valor } }), (r) => r.ok && feito())}>Aplicar</Button>
        {admin && (
          <Button variant={certeza ? "danger" : "ghost"} disabled={pending} onClick={() => (certeza ? run(() => apagarContatos(brandId, ids), (r) => r.ok && setTimeout(feito, 1800)) : setCerteza(true))}>
            {certeza ? `Apagar ${ids.length} de vez` : "Apagar"}
          </Button>
        )}
      </div>
      <Feedback msg={msg} />
    </div>
  );
}

function Ficha({ brandId, c, fechar }: { brandId: number; c: EmContact | null; fechar: (mudou: boolean) => void }) {
  const { pending, msg, run } = useAction();
  const dia = (d: Date | null) => (d ? new Date(d).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "nunca");
  return (
    <Dialog open onOpenChange={(a) => !a && fechar(false)}>
      <DialogContent side title={c ? (c.name ?? c.email) : "Novo contato"}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const v = (k: string) => String(f.get(k) ?? "");
            run(
              () =>
                salvarContato({
                  id: c?.id, brandId, email: v("email"), consent: v("consent"),
                  campos: {
                    name: v("name"), phone: v("phone"), organization: v("organization"), jobTitle: v("jobTitle"), area: v("area"), seniority: v("seniority") || null, uf: v("uf") || null,
                    city: v("city"), relation: v("relation") || null, tags: v("tags").split(",").map((t) => t.trim()).filter(Boolean), notes: v("notes"),
                  },
                }),
              (r) => r.ok && fechar(true)
            );
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo id="name" nome="Nome" padrao={c?.name} />
            <Campo id="email" nome="E-mail" tipo="email" padrao={c?.email} obrigatorio />
            <Campo id="organization" nome="Empresa" padrao={c?.organization} />
            <Campo id="jobTitle" nome="Cargo" padrao={c?.jobTitle} />
            <Escolha id="seniority" nome="Senioridade" padrao={c?.seniority} opcoes={SENIORIDADES.map((s) => [s.key, s.nome])} />
            <Campo id="area" nome="Área de atuação" padrao={c?.area} lista="areas-atuacao" />
            <Escolha id="uf" nome="Estado" padrao={c?.uf} opcoes={Object.entries(UFS)} />
            <Campo id="city" nome="Cidade" padrao={c?.city} />
            <Escolha id="relation" nome="Relação" padrao={c?.relation} opcoes={RELACOES.map((s) => [s.key, s.nome])} />
            <Campo id="phone" nome="Telefone" padrao={c?.phone} />
          </div>
          <Campo id="tags" nome="Etiquetas, separadas por vírgula" padrao={c?.tags.join(", ")} />
          <Escolha id="consent" nome="Como entrou na base" padrao={c?.consent} opcoes={ENTRADAS.map((s) => [s.key, s.nome])} obrigatorio />
          <div>
            <Label htmlFor="ct-notes">Anotações</Label>
            <Textarea id="ct-notes" name="notes" defaultValue={c?.notes ?? ""} maxLength={2000} />
          </div>
          {c && (
            <p className="rounded-2xl bg-soft p-4 text-[15px] text-ink-muted">
              <b className="text-ink">{STATUS_CONTATO[c.status]}</b>. Último envio: {dia(c.lastSentAt)}. Última abertura: {dia(c.lastOpenedAt)}. Último clique: {dia(c.lastClickedAt)}.
            </p>
          )}
          <Feedback msg={msg?.ok ? null : msg} />
          <div className="flex flex-wrap gap-2">
            <Button disabled={pending}>{pending ? "Salvando" : "Salvar"}</Button>
            {c?.status === "ativo" && <Button type="button" variant="ghost" disabled={pending} onClick={() => run(() => mudarSituacao(brandId, c.id, false), (r) => r.ok && fechar(true))}>Tirar da lista</Button>}
            {c?.status === "descadastrado" && <Button type="button" variant="outline" disabled={pending} onClick={() => run(() => mudarSituacao(brandId, c.id, true), (r) => r.ok && fechar(true))}>A pessoa pediu para voltar</Button>}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Campo({ id, nome, padrao, tipo = "text", obrigatorio, lista }: { id: string; nome: string; padrao?: string | null; tipo?: string; obrigatorio?: boolean; lista?: string }) {
  return (
    <div>
      <Label htmlFor={`ct-${id}`}>{nome}</Label>
      <Input id={`ct-${id}`} name={id} type={tipo} defaultValue={padrao ?? ""} required={obrigatorio} list={lista} autoComplete="off" />
    </div>
  );
}
function Escolha({ id, nome, padrao, opcoes, obrigatorio }: { id: string; nome: string; padrao?: string | null; opcoes: [string, string][]; obrigatorio?: boolean }) {
  return (
    <div>
      <Label htmlFor={`ct-${id}`}>{nome}</Label>
      <Select id={`ct-${id}`} name={id} defaultValue={padrao ?? ""} required={obrigatorio}>
        <option value="">{obrigatorio ? "Escolha" : "Sem informação"}</option>
        {opcoes.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
      </Select>
    </div>
  );
}

function Importar({ brandId, fechar }: { brandId: number; fechar: (mudou: boolean) => void }) {
  const [tabela, setTabela] = useState<string[][] | null>(null);
  const [colunas, setColunas] = useState<(Coluna | null)[]>([]);
  const [consent, setConsent] = useState("");
  const [relation, setRelation] = useState("");
  const [tag, setTag] = useState("");
  const [progresso, setProgresso] = useState<number | null>(null);
  const [erro, setErro] = useState("");
  const [fim, setFim] = useState<{ novos: number; atualizados: number } | null>(null);
  const arquivo = useRef<HTMLInputElement>(null);

  const abre = (texto: string) => {
    const t = lerTabela(texto);
    if (t.length === 0) return setErro("Não achei nenhuma linha.");
    if (t.length > 20_001) return setErro("São mais de 20 mil linhas. Divida o arquivo.");
    const cab = t[0].map(adivinhaColuna);
    // sem cabeçalho: procura a coluna que tem @
    const temCab = cab.some(Boolean) && !t[0].some((x) => x.includes("@"));
    const largura = Math.max(...t.slice(0, 50).map((l) => l.length));
    const cols = Array.from({ length: largura }, (_, i) => (temCab ? (cab[i] ?? null) : t[0][i]?.includes("@") ? ("email" as Coluna) : null));
    if (!cols.includes("email")) {
      const i = cols.findIndex((_, j) => t.slice(1, 20).some((l) => l[j]?.includes("@")));
      if (i >= 0) cols[i] = "email";
    }
    setErro("");
    setColunas(cols.map((c, i) => (c && cols.indexOf(c) === i ? c : null)));
    setTabela(temCab ? t : [Array.from({ length: largura }, (_, i) => `Coluna ${i + 1}`), ...t]);
  };
  const pronto = useMemo(() => (tabela && colunas.includes("email") ? montarLinhas(tabela.slice(1), colunas) : null), [tabela, colunas]);

  const importa = async () => {
    if (!pronto) return;
    setErro("");
    const soma = { novos: 0, atualizados: 0 };
    for (let i = 0; i < pronto.boas.length; i += 500) {
      setProgresso(i / pronto.boas.length);
      const r = await importarContatos({ brandId, linhas: pronto.boas.slice(i, i + 500), consent, relation: relation || null, tag }).catch(() => null);
      if (!r?.ok || !r.data) {
        setProgresso(null);
        return setErro(`${r?.message ?? "A conexão caiu."}${i ? ` As primeiras ${i} linhas já entraram; pode importar o arquivo de novo, sem duplicar.` : ""}`);
      }
      soma.novos += r.data.novos;
      soma.atualizados += r.data.atualizados;
    }
    setProgresso(null);
    setFim(soma);
  };

  return (
    <Dialog open onOpenChange={(a) => !a && progresso === null && fechar(!!fim)}>
      <DialogContent title="Importar contatos" className="max-w-2xl" description={tabela || fim ? undefined : "Copie as células do Excel ou do Google Sheets e cole aqui, com os títulos das colunas. Ou envie um arquivo CSV."}>
        {fim ? (
          <div className="flex flex-col gap-4">
            <p className="text-[17px]"><b>{fim.novos}</b> {fim.novos === 1 ? "contato novo" : "contatos novos"} e <b>{fim.atualizados}</b> que já existiam. Quem já existia só ganhou o que estava vazio, e quem saiu da lista continua fora.</p>
            <Button onClick={() => fechar(true)}>Ver a base</Button>
          </div>
        ) : !tabela ? (
          <form className="flex flex-col gap-3" onSubmit={(e) => (e.preventDefault(), abre(String(new FormData(e.currentTarget).get("texto") ?? "")))}>
            <Textarea name="texto" aria-label="Contatos copiados da planilha" className="min-h-[200px] font-mono text-[14px]" placeholder={"Nome\tE-mail\tEmpresa\tCargo\tCidade\nAna Souza\tana@empresa.com\tEmpresa\tDiretora\tCuritiba/PR"} />
            <Feedback msg={erro ? { ok: false, text: erro } : null} />
            <div className="flex flex-wrap gap-2">
              <Button>Continuar</Button>
              <Button type="button" variant="outline" onClick={() => arquivo.current?.click()}><Upload className="h-4 w-4" /> Enviar CSV</Button>
              <input
                ref={arquivo}
                type="file"
                accept=".csv,.txt,.tsv,text/csv"
                className="sr-only"
                aria-label="Arquivo CSV"
                tabIndex={-1}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  if (/\.xlsx?$/i.test(f.name)) return setErro("Arquivo do Excel não abre aqui. Copie as células e cole, ou salve como CSV.");
                  abre(lerArquivo(await f.arrayBuffer()));
                }}
              />
            </div>
          </form>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="max-h-[34vh] overflow-auto rounded-2xl bg-soft">
              <table className="w-full text-left text-[14.5px]">
                <thead>
                  <tr>
                    {colunas.map((c, i) => (
                      <th key={i} className="min-w-[150px] p-2 align-top font-semibold">
                        <span className="mb-1 block truncate text-ink-muted">{tabela[0][i] || `Coluna ${i + 1}`}</span>
                        <Select className="h-10 text-[14.5px]" aria-label={`O que é a coluna ${tabela[0][i] || i + 1}`} value={c ?? ""} onChange={(e) => {
                          const novo = (e.target.value || null) as Coluna | null;
                          setColunas(colunas.map((x, j) => (j === i ? novo : x === novo ? null : x)));
                        }}>
                          <option value="">Ignorar</option>
                          {Object.entries(COLUNAS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
                        </Select>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tabela.slice(1, 5).map((l, i) => <tr key={i} className="border-t border-border">{colunas.map((c, j) => <td key={j} className={`max-w-[220px] truncate p-2 ${c ? "" : "text-ink-faint"}`}>{l[j]}</td>)}</tr>)}
                </tbody>
              </table>
            </div>
            {!pronto ? (
              <p className="text-coral">Diga qual coluna é o e-mail.</p>
            ) : (
              <p>
                <b>{pronto.boas.length}</b> {pronto.boas.length === 1 ? "contato pronto" : "contatos prontos"}
                {pronto.ruins > 0 && `, ${pronto.ruins} sem e-mail válido`}{pronto.repetidas > 0 && `, ${pronto.repetidas} ${pronto.repetidas === 1 ? "repetido" : "repetidos"}`}.
                <span className="block text-[14.5px] text-ink-muted">O estado sai da cidade e a senioridade sai do cargo, quando dá para ter certeza.</span>
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="im-consent">Como essas pessoas entraram na base?</Label>
                <Select id="im-consent" value={consent} onChange={(e) => setConsent(e.target.value)}>
                  <option value="">Escolha</option>
                  {ENTRADAS.map((e) => <option key={e.key} value={e.key}>{nomeEntrada(e.key)}</option>)}
                </Select>
                <p className="mt-1 text-[14px] text-ink-muted">Se a lista foi comprada ou coletada na internet, não importe.</p>
              </div>
              <div>
                <Label htmlFor="im-rel">Relação, para quem vier sem</Label>
                <Select id="im-rel" value={relation} onChange={(e) => setRelation(e.target.value)}>
                  <option value="">Sem informação</option>
                  {RELACOES.map((r) => <option key={r.key} value={r.key}>{r.nome}</option>)}
                </Select>
              </div>
              <div>
                <Label htmlFor="im-tag">Etiqueta para todos</Label>
                <Input id="im-tag" value={tag} onChange={(e) => setTag(e.target.value)} maxLength={40} placeholder="feira-2026" />
              </div>
            </div>
            <Feedback msg={erro ? { ok: false, text: erro } : null} />
            <div className="flex flex-wrap gap-2">
              <Button disabled={!pronto?.boas.length || !consent || progresso !== null} onClick={importa}>
                {progresso !== null ? `Importando, ${Math.round(progresso * 100)}%` : `Importar ${pronto?.boas.length ?? 0}`}
              </Button>
              <Button variant="ghost" disabled={progresso !== null} onClick={() => setTabela(null)}>Voltar</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
