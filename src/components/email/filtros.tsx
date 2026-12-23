"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input, Label, Select } from "@/components/ui/input";
import {
  AREAS_ATUACAO, CAMPOS, COMPORTAMENTOS, descreveRegra, nomeRelacao, nomeSenioridade, RELACOES, SENIORIDADES, UFS, VAZIO, type Campo, type Regra,
} from "@/lib/email/tipos";
import { cn } from "@/lib/utils";

export type Valores = Record<string, { valor: string; n: number }[]>;

/** Opções do campo: as que existem na base primeiro, com quantas pessoas cada uma tem. */
function opcoes(campo: Campo, valores: Valores) {
  const tem = new Map((valores[campo] ?? []).map((v) => [v.valor, v.n]));
  const fixas = campo === "uf" ? Object.keys(UFS) : campo === "seniority" ? SENIORIDADES.map((s) => s.key) : campo === "relation" ? RELACOES.map((s) => s.key) : campo === "area" ? AREAS_ATUACAO : [];
  const nome = (v: string) => (campo === "uf" ? (UFS[v] ?? v) : campo === "seniority" ? nomeSenioridade(v) : campo === "relation" ? nomeRelacao(v) : v);
  return [...new Set([...tem.keys(), ...fixas])].map((v) => ({ v, nome: nome(v), n: tem.get(v) ?? 0 }));
}

/** Etiquetas dos filtros em uso, com o botão de somar mais um. */
export function Filtros({ regras, setRegras, valores }: { regras: Regra[]; setRegras: (r: Regra[]) => void; valores: Valores }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {regras.map((r, i) => (
        <span key={i} className="inline-flex min-h-10 items-center gap-1 rounded-[13px] bg-area/15 pl-3.5 text-[14.5px] font-semibold">
          {descreveRegra(r)}
          <button type="button" aria-label={`Tirar o filtro ${descreveRegra(r)}`} className="grid h-10 w-9 cursor-pointer place-items-center" onClick={() => setRegras(regras.filter((_, j) => j !== i))}>
            <X className="h-4 w-4" />
          </button>
        </span>
      ))}
      <NovoFiltro valores={valores} onAdd={(r) => setRegras([...regras, r])} />
    </div>
  );
}

function NovoFiltro({ valores, onAdd }: { valores: Valores; onAdd: (r: Regra) => void }) {
  const [aberto, setAberto] = useState(false);
  const [campo, setCampo] = useState<Campo>("uf");
  const [op, setOp] = useState<"e" | "nao">("e");
  const [marcados, setMarcados] = useState<string[]>([]);
  const [busca, setBusca] = useState("");
  const [oque, setOque] = useState<string>("abriu");
  const [dias, setDias] = useState(90);
  const comp = campo === "comportamento";
  const lista = comp ? [] : opcoes(campo, valores).filter((o) => o.nome.toLowerCase().includes(busca.trim().toLowerCase()));
  const marca = (v: string) => setMarcados(marcados.includes(v) ? marcados.filter((x) => x !== v) : [...marcados, v]);
  const limpa = () => (setMarcados([]), setBusca(""), setOp("e"));
  return (
    <Dialog open={aberto} onOpenChange={(a) => (setAberto(a), a && limpa())}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm"><Plus className="h-4 w-4" /> Filtro</Button>
      </DialogTrigger>
      <DialogContent title="Filtrar por" description="Dentro de um filtro vale qualquer opção marcada. Entre filtros, valem todos.">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Campo">
            {CAMPOS.map((c) => (
              <button
                key={c.key}
                type="button"
                aria-pressed={campo === c.key}
                onClick={() => (setCampo(c.key), limpa())}
                className={cn("h-10 cursor-pointer rounded-[13px] px-3.5 text-[14.5px] font-semibold", campo === c.key ? "bg-navy text-on-navy" : "bg-soft text-ink-muted hover:text-ink")}
              >
                {c.nome}
              </button>
            ))}
          </div>
          {comp ? (
            <div className="grid grid-cols-[1fr_auto] gap-3">
              <div>
                <Label htmlFor="fl-oque">Comportamento</Label>
                <Select id="fl-oque" value={oque} onChange={(e) => setOque(e.target.value)}>
                  {COMPORTAMENTOS.map((c) => <option key={c.key} value={c.key}>{c.nome}{c.dias ? "..." : ""}</option>)}
                </Select>
              </div>
              {COMPORTAMENTOS.find((c) => c.key === oque)?.dias && (
                <div>
                  <Label htmlFor="fl-dias">Dias</Label>
                  <Input id="fl-dias" type="number" min={1} max={730} className="w-24" value={dias} onChange={(e) => setDias(Math.min(730, Math.max(1, Number(e.target.value) || 1)))} />
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-[auto_1fr] gap-2">
                <Select aria-label="Condição" value={op} onChange={(e) => setOp(e.target.value as "e" | "nao")}>
                  <option value="e">É</option>
                  <option value="nao">Não é</option>
                </Select>
                <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Procurar" aria-label="Procurar opção" />
              </div>
              <div className="max-h-[38vh] overflow-y-auto rounded-2xl bg-soft p-1.5">
                {[...lista, { v: VAZIO, nome: "Sem informação", n: 0 }].map((o) => (
                  <label key={o.v} className="flex min-h-10 cursor-pointer items-center gap-3 rounded-xl px-2.5 hover:bg-area/10">
                    <input type="checkbox" className="h-[18px] w-[18px] accent-[var(--c)]" checked={marcados.includes(o.v)} onChange={() => marca(o.v)} />
                    <span className="min-w-0 flex-1 truncate">{o.nome}</span>
                    {o.n > 0 && <span className="text-[14px] text-ink-muted">{o.n}</span>}
                  </label>
                ))}
              </div>
            </>
          )}
          <Button
            type="button"
            disabled={!comp && marcados.length === 0}
            onClick={() => {
              onAdd(comp ? { campo, op: "e", valores: [oque], ...(COMPORTAMENTOS.find((c) => c.key === oque)?.dias && { dias }) } : { campo, op, valores: marcados });
              setAberto(false);
            }}
          >
            Usar filtro
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
