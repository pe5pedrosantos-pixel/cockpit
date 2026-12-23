import Link from "next/link";
import type { Numeros } from "@/lib/email/servico";
import { porcento, quandoFoi, Vazio } from "./partes";

export function Resultados({ n, saude, campanhas }: {
  n: Numeros;
  saude: { enviados: number; devolvidos: number; reclamacoes: number; pDevolvidos: number; pReclamacoes: number };
  campanhas: { id: number; title: string; quando: string; n: Numeros | null }[];
}) {
  if (n.enviados === 0) return <Vazio titulo="Ainda sem resultados">Depois do primeiro envio, aparecem aqui as aberturas, os cliques e a saúde da conta.</Vazio>;
  const barras = campanhas.filter((c) => c.n && c.n.enviados > 0).slice(0, 10);
  return (
    <>
      <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        {[
          ["Enviados em 90 dias", n.enviados.toLocaleString("pt-BR"), ""],
          ["Abriram", porcento(n.abriram, n.enviados), `${n.abriram} aberturas únicas`],
          ["Clicaram", porcento(n.clicaram, n.enviados), `${n.clicaram} pessoas`],
          ["Saíram da lista", porcento(n.sairam, n.enviados), `${n.sairam} pessoas`],
        ].map(([k, v, d]) => (
          <div key={k} className="painel">
            <p className="text-[15px] text-ink-muted">{k}</p>
            <p className="num mt-1">{v}</p>
            {d && <p className="text-[14px] text-ink-muted">{d}</p>}
          </div>
        ))}
      </section>
      <div className="g2">
        <section className="painel">
          <h2>Abertura por campanha</h2>
          <ul className="flex flex-col gap-3.5">
            {barras.map((c) => {
              const p = c.n!.abriram / c.n!.enviados;
              return (
                <li key={c.id}>
                  <Link href={`/email/campanha/${c.id}`} prefetch={false} className="block hover:opacity-80">
                    <span className="flex items-baseline justify-between gap-3">
                      <b className="truncate text-[15.5px]">{c.title}</b>
                      <span className="shrink-0 text-[15px]"><b>{porcento(c.n!.abriram, c.n!.enviados)}</b> <span className="text-ink-muted">de {c.n!.enviados}</span></span>
                    </span>
                    <span className="mt-1.5 block h-3 overflow-hidden rounded-full bg-soft"><i className="cresce block h-full rounded-full bg-area" style={{ width: `${Math.max(1, p * 100)}%` }} /></span>
                    <span className="mt-1 block text-[14px] text-ink-muted">{quandoFoi(c.quando)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
        <section className="painel">
          <h2>Saúde da conta em 30 dias</h2>
          <Medidor nome="E-mails que voltaram" valor={saude.pDevolvidos} limite={0.04} casos={saude.devolvidos} />
          <Medidor nome="Marcaram como spam" valor={saude.pReclamacoes} limite={0.0008} casos={saude.reclamacoes} />
          <p className="mt-4 text-[14px] text-ink-muted">Passando do limite, com pelo menos 3 devoluções ou 2 reclamações, o cockpit para os envios da marca antes que a plataforma feche a conta.</p>
        </section>
      </div>
      <p className="text-[14px] text-ink-muted">Alguns programas de e-mail abrem as mensagens sozinhos, então a abertura real costuma ser menor. O clique é o número mais confiável.</p>
    </>
  );
}

function Medidor({ nome, valor, limite, casos }: { nome: string; valor: number; limite: number; casos: number }) {
  const passou = valor > limite;
  const pc = (v: number) => `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
  return (
    <div className="mt-3">
      <p className="flex justify-between gap-3 text-[15px]"><b>{nome}</b><span className={passou ? "font-bold text-coral" : "text-ink-muted"}>{pc(valor)} de no máximo {pc(limite)}</span></p>
      <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-soft"><i className={`block h-full rounded-full ${passou ? "bg-coral" : "bg-money"}`} style={{ width: `${Math.min(100, (valor / limite) * 100)}%` }} /></div>
      <p className="mt-1 text-[14px] text-ink-muted">{casos} {casos === 1 ? "caso" : "casos"}</p>
    </div>
  );
}
