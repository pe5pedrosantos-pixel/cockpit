"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Feedback, useAction } from "@/components/social/bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input, Label, Select } from "@/components/ui/input";
import { criarMarca } from "@/lib/actions/email";
import { PLATAFORMAS } from "@/lib/email/tipos";

export function NovaMarca({ empresas }: { empresas: { id: number; name: string; color: string }[] }) {
  const [aberta, setAberta] = useState(false);
  const [nome, setNome] = useState("");
  const [cor, setCor] = useState("#6a2be0");
  const { pending, msg, run } = useAction();
  const router = useRouter();
  return (
    <Dialog open={aberta} onOpenChange={setAberta}>
      <DialogTrigger asChild>
        <Button variant="outline"><Plus className="h-4 w-4" /> Nova marca</Button>
      </DialogTrigger>
      <DialogContent title="Nova marca" description="Cada marca tem base, visual e conta de envio separados.">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const v = (k: string) => String(f.get(k) ?? "");
            run(
              () => criarMarca({ name: nome, color: cor, provider: (v("provider") || null) as string | null, companyId: v("empresa") ? Number(v("empresa")) : null }),
              (r) => {
                if (!r.ok || !r.data) return;
                setAberta(false);
                setNome("");
                router.push(`/email?marca=${r.data.slug}&aba=marca`);
              }
            );
          }}
        >
          <div>
            <Label htmlFor="nm-empresa">Empresa do cockpit</Label>
            <Select
              id="nm-empresa"
              name="empresa"
              defaultValue=""
              onChange={(e) => {
                const x = empresas.find((y) => y.id === Number(e.target.value));
                if (x) {
                  setNome(x.name);
                  if (/^#[0-9a-f]{6}$/i.test(x.color)) setCor(x.color);
                }
              }}
            >
              <option value="">Outra</option>
              {empresas.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </Select>
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-3">
            <div>
              <Label htmlFor="nm-nome">Nome da marca</Label>
              <Input id="nm-nome" required maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="nm-cor">Cor</Label>
              <Input id="nm-cor" type="color" className="w-16 p-1.5" value={cor} onChange={(e) => setCor(e.target.value)} />
            </div>
          </div>
          <div>
            <Label htmlFor="nm-prov">Plataforma de envio</Label>
            <Select id="nm-prov" name="provider" defaultValue="">
              <option value="">Decidir depois</option>
              {PLATAFORMAS.map((x) => <option key={x.key} value={x.key}>{x.nome}</option>)}
            </Select>
          </div>
          <Feedback msg={msg?.ok ? null : msg} />
          <Button disabled={pending}>{pending ? "Criando" : "Criar marca"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
