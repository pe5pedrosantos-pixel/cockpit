"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Feedback, useAction } from "@/components/social/bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { apagarSegmento, buscarContatos, salvarSegmento } from "@/lib/actions/email";
import { descreveRegra, type Regra } from "@/lib/email/tipos";
import { Filtros, type Valores } from "./filtros";
import { Vazio } from "./partes";

export interface SegmentoItem { id: number; name: string; regras: Regra[]; total: number; ativos: number }

export function Segmentos({ brandId, segmentos, valores }: { brandId: number; segmentos: SegmentoItem[]; valores: Valores }) {
  const [editando, setEditando] = useState<{ id?: number; name: string; regras: Regra[] } | null>(null);
  const { pending, msg, run } = useAction();
  const novo = <Button onClick={() => setEditando({ name: "", regras: [] })}><Plus className="h-4 w-4" /> Novo segmento</Button>;
  return (
    <>
      <Feedback msg={msg} />
      {segmentos.length === 0 ? (
        <Vazio titulo="Nenhum segmento ainda" acao={novo}>
          Um segmento é um filtro com nome, como donos de empresas solares em SC e no PR. Ele se atualiza sozinho quando a base muda.
        </Vazio>
      ) : (
        <>
          <div className="self-start">{novo}</div>
          <div className="grid gap-3.5 lg:grid-cols-2">
            {segmentos.map((s) => (
              <section key={s.id} className="painel flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="titulo !mb-0 [overflow-wrap:anywhere]">{s.name}</h2>
                  <p className="shrink-0 text-right"><b className="num">{s.ativos}</b><br /><span className="text-[14px] text-ink-muted">podem receber</span></p>
                </div>
                <ul className="flex flex-col gap-1 text-[15px] text-ink-muted">{s.regras.map((r, i) => <li key={i}>{descreveRegra(r)}</li>)}</ul>
                <div className="mt-auto flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setEditando({ id: s.id, name: s.name, regras: s.regras })}>Editar</Button>
                  <Button variant="ghost" size="sm" disabled={pending} aria-label={`Apagar o segmento ${s.name}`} onClick={() => run(() => apagarSegmento(brandId, s.id))}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </section>
            ))}
          </div>
        </>
      )}
      {editando && <SegmentoDialog brandId={brandId} valores={valores} inicial={editando} fechar={() => setEditando(null)} />}
    </>
  );
}

export function SegmentoDialog({ brandId, valores, inicial, fechar }: { brandId: number; valores: Valores; inicial: { id?: number; name: string; regras: Regra[] }; fechar: () => void }) {
  const [nome, setNome] = useState(inicial.name);
  const [regras, setRegras] = useState(inicial.regras);
  const [n, setN] = useState<number | null>(null);
  const { pending, msg, run } = useAction();
  useEffect(() => {
    let vale = true;
    setN(null);
    buscarContatos({ brandId, regras, q: "", status: "ativo", pagina: 1 }).then((r) => vale && setN(r.data?.total ?? null), () => {});
    return () => void (vale = false);
  }, [brandId, regras]);
  return (
    <Dialog open onOpenChange={(a) => !a && fechar()}>
      <DialogContent title={inicial.id ? "Editar segmento" : "Novo segmento"} className="max-w-xl">
        <form className="flex flex-col gap-4" onSubmit={(e) => (e.preventDefault(), run(() => salvarSegmento({ id: inicial.id, brandId, name: nome, regras }), (r) => r.ok && fechar()))}>
          <div>
            <Label htmlFor="sg-nome">Nome</Label>
            <Input id="sg-nome" value={nome} onChange={(e) => setNome(e.target.value)} required maxLength={80} placeholder="Donos de solar em SC e no PR" />
          </div>
          <div>
            <p className="mb-1.5 text-[14px] font-semibold text-ink-muted">Quem entra</p>
            <Filtros regras={regras} setRegras={setRegras} valores={valores} />
          </div>
          <p className="rounded-2xl bg-soft p-4" aria-live="polite">
            {n === null ? "Contando" : <><b className="text-[22px] font-extrabold tracking-[-0.03em]">{n}</b> {n === 1 ? "pessoa pode" : "pessoas podem"} receber hoje</>}
          </p>
          <Feedback msg={msg?.ok ? null : msg} />
          <Button disabled={pending || regras.length === 0}>{pending ? "Salvando" : "Salvar segmento"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
