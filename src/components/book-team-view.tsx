import { desc, sum } from "drizzle-orm";
import { db } from "@/lib/db";
import { bookCosts, bookGiveaways, bookSales } from "@/lib/db/schema";
import { channelLabel } from "@/lib/book";
import { Badge } from "@/components/ui/badge";
import { Hero } from "@/components/ui/hero";
import { Stat } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const dmy = (iso: string) => iso.split("-").reverse().join("/");
const th = "px-3 py-2 text-left font-medium";
const td = "px-3 py-2 align-top";

/**
 * Livro para a equipe: quem comprou e o que falta entregar.
 * Preço, taxa, frete, custo e lucro não são nem consultados aqui.
 */
export async function BookTeamView() {
  const [sales, gifts, [printed]] = await Promise.all([
    db
      .select({
        id: bookSales.id,
        soldAt: bookSales.soldAt,
        buyerName: bookSales.buyerName,
        orderCode: bookSales.orderCode,
        email: bookSales.email,
        phone: bookSales.phone,
        cityUf: bookSales.cityUf,
        channel: bookSales.channel,
        phase: bookSales.phase,
        qty: bookSales.qty,
        delivered: bookSales.delivered,
      })
      .from(bookSales)
      .orderBy(desc(bookSales.soldAt), desc(bookSales.id)),
    db
      .select({
        id: bookGiveaways.id,
        givenAt: bookGiveaways.givenAt,
        recipient: bookGiveaways.recipient,
        reason: bookGiveaways.reason,
        qty: bookGiveaways.qty,
      })
      .from(bookGiveaways)
      .orderBy(desc(bookGiveaways.givenAt)),
    db.select({ units: sum(bookCosts.units) }).from(bookCosts),
  ]);

  const total = (rows: { qty: number }[]) => rows.reduce((n, r) => n + r.qty, 0);
  const sold = total(sales);
  const given = total(gifts);
  const pre = total(sales.filter((s) => s.phase === "pre_venda"));
  const toDeliver = total(sales.filter((s) => !s.delivered));
  const print = Number(printed?.units ?? 0);

  return (
    <div className="page">
      <Hero
        eyebrow="O Poder das Conexões"
        title={`${sold} ${sold === 1 ? "livro vendido" : "livros vendidos"}`}
        detail={toDeliver > 0 ? `${toDeliver} ainda a entregar.` : "Tudo entregue."}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Na pré-venda" value={pre} />
        <Stat label="A entregar" value={toDeliver} tone={toDeliver > 0 ? "attention" : "default"} />
        <Stat label="Dados de presente" value={given} />
        <Stat label="Em estoque" value={print > 0 ? print - sold - given : "—"} note={print > 0 ? `Tiragem de ${print}` : undefined} />
      </div>

      <section className="painel">
        <h2>Vendas</h2>
        {sales.length === 0 ? (
          <p className="text-ink-muted">Nenhuma venda registrada.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-[14.5px]">
              <thead>
                <tr className="border-b border-border text-ink-muted">
                  <th className={th}>Data</th>
                  <th className={th}>Comprador</th>
                  <th className={th}>Canal</th>
                  <th className={th}>Fase</th>
                  <th className={cn(th, "text-right")}>Qtd</th>
                  <th className={th}>Entrega</th>
                </tr>
              </thead>
              <tbody>
                {sales.map((s) => (
                  <tr key={s.id} className="border-b border-border/70">
                    <td className={cn(td, "whitespace-nowrap")}>{dmy(s.soldAt)}</td>
                    <td className={td}>
                      <p className="font-medium text-ink">
                        {s.buyerName}
                        {s.orderCode && <span className="ml-1.5 text-[13px] text-ink-faint">{s.orderCode}</span>}
                      </p>
                      <p className="text-[13.5px] text-ink-muted">{[s.cityUf, s.email, s.phone].filter(Boolean).join(" · ")}</p>
                    </td>
                    <td className={td}>{channelLabel(s.channel)}</td>
                    <td className={td}>{s.phase === "pre_venda" ? "Pré-venda" : "Venda"}</td>
                    <td className={cn(td, "text-right tabular-nums")}>{s.qty}</td>
                    <td className={td}>
                      <Badge tone={s.delivered ? "success" : "warning"}>{s.delivered ? "Entregue" : "A entregar"}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {gifts.length > 0 && (
        <section className="painel">
          <h2>Livros dados</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-[14.5px]">
              <thead>
                <tr className="border-b border-border text-ink-muted">
                  <th className={th}>Data</th>
                  <th className={th}>Para quem</th>
                  <th className={th}>Motivo</th>
                  <th className={cn(th, "text-right")}>Qtd</th>
                </tr>
              </thead>
              <tbody>
                {gifts.map((g) => (
                  <tr key={g.id} className="border-b border-border/70">
                    <td className={td}>{dmy(g.givenAt)}</td>
                    <td className={td}>{g.recipient}</td>
                    <td className={cn(td, "text-ink-muted")}>{g.reason}</td>
                    <td className={cn(td, "text-right tabular-nums")}>{g.qty}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
