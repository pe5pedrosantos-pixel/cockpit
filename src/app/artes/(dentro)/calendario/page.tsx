import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Hero } from "@/components/ui/hero";
import { Badge } from "@/components/ui/badge";
import { exigeCliente } from "@/lib/artes/acesso";
import { diaSemana, gradeDoMes, hojeSP, NOME_DO_STATUS, nomeMes, porData, somarMeses } from "@/lib/artes/regras";
import { pecasDoCliente } from "@/lib/artes/servico";

export const metadata: Metadata = { title: "Calendário" };

export default async function CalendarioPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const quem = await exigeCliente();
  const pecas = porData(await pecasDoCliente(quem)).filter((p) => p.data);
  const hoje = hojeSP();
  const { mes: pedido } = await searchParams;
  // abre no mês da próxima publicação, não num mês vazio
  const proxima = pecas.find((p) => p.data! >= hoje)?.data?.slice(0, 7);
  const mes = pedido && /^20\d\d-(0[1-9]|1[0-2])$/.test(pedido) ? pedido : (proxima ?? hoje.slice(0, 7));
  const doMes = pecas.filter((p) => p.data!.startsWith(mes));
  const n = doMes.length;
  return (
    <div className="page">
      <Hero
        eyebrow="Calendário"
        title={nomeMes(mes).replace(/^./, (c) => c.toUpperCase())}
        detail={n === 0 ? "Nenhuma arte com data neste mês." : `${n} ${n === 1 ? "publicação prevista" : "publicações previstas"}.`}
        actions={
          <div className="setas">
            <Link href={`/artes/calendario?mes=${somarMeses(mes, -1)}`} aria-label="Mês anterior"><ArrowLeft /></Link>
            <Link href={`/artes/calendario?mes=${somarMeses(mes, 1)}`} aria-label="Próximo mês"><ArrowRight /></Link>
          </div>
        }
      />
      <section className="calc" aria-label={`Dias de ${nomeMes(mes)}`}>
        {["seg", "ter", "qua", "qui", "sex", "sáb", "dom"].map((d) => <b key={d}>{d}</b>)}
        {gradeDoMes(mes).map((d, i) =>
          d ? (
            <div key={d} className="casa" data-hoje={d === hoje ? 1 : undefined}>
              <span className="nd">{Number(d.slice(8))}</span>
              {doMes.filter((p) => p.data === d).map((p) => (
                <Link key={p.id} href={`/artes?ver=${p.id}`} className="evc" data-s={p.status} title={p.titulo}>{p.titulo}</Link>
              ))}
            </div>
          ) : (
            <div key={`v${i}`} className="casa vazia" />
          )
        )}
      </section>
      {n > 0 && (
        <section className="painel">
          <h2>Em ordem</h2>
          <ul>
            {doMes.map((p) => (
              <li key={p.id} className="border-t border-border first:border-0">
                <Link href={`/artes?ver=${p.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3.5">
                  <span className="min-w-0">
                    <b className="block font-bold">{p.titulo}</b>
                    <span className="text-[15px] text-ink-muted">{[diaSemana(p.data), p.rede, p.formato].filter(Boolean).join(", ")}</span>
                  </span>
                  <Badge tone={p.status === "aprovacao" ? "primary" : p.status === "ajuste" ? "default" : "success"}>{NOME_DO_STATUS[p.status]}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
