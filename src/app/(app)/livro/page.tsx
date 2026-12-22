import { asc, desc } from "drizzle-orm";
import { Check, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { bookCosts, bookGiveaways, bookSales, bookSettings } from "@/lib/db/schema";
import { isAdmin } from "@/lib/auth";
import { BookShelf } from "@/components/book-shelf";
import { Num } from "@/components/motion/num";
import { Stat } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { BarList, BreakevenChart, DailyBars, SERIES, SplitBar } from "@/components/book-charts";
import { Input, Label, Select } from "@/components/ui/input";
import {
  addCost, addGiveaway, addSale, deleteCost, deleteGiveaway, deleteSale, saveSettings, toggleDelivered,
} from "@/lib/actions/book";
import {
  type BookSettings, categoryLabel, channelLabel, CHANNELS, COST_CATEGORIES, pct, saleFee, saleShipping, summarize,
} from "@/lib/book";
import { money } from "@/lib/finance";
import { todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

const n = (v: string | null) => (v === null ? null : Number(v));
const dmy = (iso: string) => iso.split("-").reverse().join("/");
const nextDay = (iso: string) => {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};
const box = "rounded-xl bg-paper";
const th = "px-3 py-2 text-left font-medium";
const td = "px-3 py-2 align-top";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function AddForm({ title, action, children }: { title: string; action: (f: FormData) => Promise<void>; children: React.ReactNode }) {
  return (
    <details className={cn(box, "px-4 py-3 [&:not([open])]:border-transparent [&:not([open])]:bg-transparent [&:not([open])]:p-0")}>
      <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-[13px] bg-navy px-4 py-2.5 text-[15px] font-semibold text-on-navy hover:opacity-90 [&::-webkit-details-marker]:hidden">{title}</summary>
      <form action={action} className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        {children}
        <div className="col-span-2 flex items-end md:col-span-4">
          <Button type="submit" size="sm">Salvar</Button>
        </div>
      </form>
    </details>
  );
}

function IconAction({ action, label, children }: { action: () => Promise<void>; label: string; children: React.ReactNode }) {
  return (
    <form action={action}>
      <button type="submit" aria-label={label} title={label} className="rounded p-1 text-ink-muted hover:bg-ink/[0.05] hover:text-ink">
        {children}
      </button>
    </form>
  );
}

export default async function LivroPage() {
  // colaborador vê tudo, mas só o admin lança, altera e apaga
  const admin = await isAdmin();
  const [saleRows, giftRows, costRows, [cfgRow]] = await Promise.all([
    db.select().from(bookSales).orderBy(desc(bookSales.soldAt), desc(bookSales.id)),
    db.select().from(bookGiveaways).orderBy(desc(bookGiveaways.givenAt)),
    db.select().from(bookCosts).orderBy(asc(bookCosts.paidAt)),
    db.select().from(bookSettings).limit(1),
  ]);

  const cfg: BookSettings = {
    presalePrice: Number(cfgRow?.presalePrice ?? 44.9),
    regularPrice: n(cfgRow?.regularPrice ?? null),
    pixFeePct: Number(cfgRow?.pixFeePct ?? 0.99),
    cardFeePct: Number(cfgRow?.cardFeePct ?? 4.98),
    taxPct: Number(cfgRow?.taxPct ?? 4),
    shippingAvg: Number(cfgRow?.shippingAvg ?? 0),
  };
  const sales = saleRows.map((s) => ({ ...s, unitPrice: Number(s.unitPrice), fee: n(s.fee), shippingCost: n(s.shippingCost) }));
  const gifts = giftRows.map((g) => ({ ...g, shippingCost: n(g.shippingCost) }));
  const costs = costRows.map((c) => ({ ...c, amount: Number(c.amount) }));
  const today = todayISO();
  const r = summarize(sales, gifts, costs, cfg, today);
  const totalOut = r.investment + r.giftShipping;

  // curva do caixa recuperado e vendas por dia, da 1ª venda até hoje
  const curve: { date: string; value: number }[] = [];
  const daily: { date: string; units: number }[] = [];
  if (sales.length > 0) {
    const firstDay = sales.reduce((m, s) => (s.soldAt < m ? s.soldAt : m), sales[0].soldAt);
    let acc = 0;
    for (let d = firstDay; d <= today; d = nextDay(d)) {
      const ofDay = sales.filter((s) => s.soldAt === d);
      acc += ofDay.reduce((a, s) => a + s.qty * s.unitPrice * (1 - cfg.taxPct / 100) - saleFee(s, cfg) - saleShipping(s, cfg), 0);
      curve.push({ date: d, value: acc });
      daily.push({ date: d, units: ofDay.reduce((a, s) => a + s.qty, 0) });
    }
  }
  const tally = (key: (s: (typeof sales)[number]) => string) =>
    Object.entries(sales.reduce<Record<string, number>>((m, s) => ({ ...m, [key(s)]: (m[key(s)] ?? 0) + s.qty }), {}))
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value);
  const payRows = tally((s) => (s.channel !== "site" ? "Pix direto" : s.paymentMethod === "pix" ? "Pix no site" : "Cartão no site"));
  const ufRows = tally((s) => (s.cityUf?.includes("/") ? s.cityUf.split("/").pop()!.trim() : s.cityUf || "Sem cidade")).slice(0, 6);
  const dre = [
    { label: "Receita bruta", value: r.revenue, total: true },
    { label: "Custo dos livros vendidos", value: r.cogs },
    { label: "Lucro bruto", value: r.grossProfit, total: true },
    { label: "Taxas de pagamento", value: r.fees },
    { label: `Imposto (${cfg.taxPct}%)`, value: r.taxes },
    { label: "Frete das vendas", value: r.shipping },
    { label: "Livros dados (livro + frete)", value: r.giftBooksCost + r.giftShipping },
    { label: "Outros custos (revisão, fretes avulsos...)", value: r.otherCosts },
    { label: "Lucro líquido", value: r.netProfit, total: true },
  ];

  return (
    <div className="page">
      <section data-hero className="hero">
        <BookShelf
          sold={r.unitsSold}
          cash={costs.length > 0 ? r.cash : 0}
          price={r.price}
          feeRate={r.revenue > 0 ? r.fees / r.revenue : cfg.cardFeePct / 100}
          taxPct={cfg.taxPct}
          shipping={cfg.shippingAvg}
          forecast={r.breakevenDate ? `No ritmo atual, por volta de ${dmy(r.breakevenDate)}.` : null}
        >
          <Button asChild variant="outline">
            <a href="#vendas">{admin ? "Registrar venda" : "Ver vendas"}</a>
          </Button>
        </BookShelf>
      </section>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Livros vendidos" value={r.unitsSold} note={`${r.unitsPre} na pré-venda · ${r.unitsRegular} depois`} />
        <Stat label="Receita" value={<Num value={r.revenue} as="money" />} note={`${money(r.netIn)} líquido de taxa, imposto e frete`} tone="money" />
        <Stat label="Lucro bruto" value={<Num value={r.grossProfit} as="money" />} note={`Margem bruta ${pct(r.grossMargin)}`} />
        <Stat label="Lucro líquido" value={<Num value={r.netProfit} as="money" />} tone={r.netProfit < 0 ? "attention" : "money"} note={`Margem líquida ${pct(r.netMargin)}`} />
      </div>

      <section className={cn(box, "flex flex-col gap-4 px-5 py-5")}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-semibold text-ink-muted">Ponto de equilíbrio</p>
            <p className="mt-1 font-display text-[34px] font-extrabold leading-none tracking-[-0.03em] text-ink tabular-nums">
              {totalOut > 0 ? pct(Math.min(r.recovered, 1)) : "—"}
              <span className="ml-2 text-[15.5px] font-semibold tracking-normal text-ink-muted">do investimento recuperado</span>
            </p>
          </div>
          <div className="flex gap-6 text-right">
            <div><p className="font-display text-[18px] font-bold tabular-nums text-ink">{r.cash >= 0 ? "0" : r.unitsToBreakeven ?? "—"}</p><p className="text-[13px] text-ink-muted">livros para se pagar</p></div>
            <div><p className="font-display text-[18px] font-bold tabular-nums text-ink">{r.cash >= 0 ? "Já se pagou" : r.breakevenDate ? dmy(r.breakevenDate) : "—"}</p><p className="text-[13px] text-ink-muted">data prevista</p></div>
          </div>
        </div>
        <Progress value={totalOut > 0 ? r.recovered * 100 : 0} label="Investimento recuperado"  />
        {costs.length > 0 && <BreakevenChart series={curve} target={totalOut} endDate={r.cash < 0 ? r.breakevenDate : null} />}
        <p className="text-[15px] text-ink">
          {costs.length === 0
            ? "Lance os custos do livro (gráfica, revisão, capa...) para calcular quando o investimento se paga."
            : r.cash >= 0
              ? `O livro já se pagou: sobram ${money(r.cash)} no caixa.`
              : r.unitsToBreakeven === null
                ? "No preço atual, cada livro não cobre taxa, imposto e frete. Revise as premissas."
                : `Faltam ${money(-r.cash)}: cerca de ${r.unitsToBreakeven} livros a ${money(r.price)}` +
                  (r.breakevenDate
                    ? `. No ritmo das últimas 2 semanas (${r.pace.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} por dia), se paga por volta de ${dmy(r.breakevenDate)}.`
                    : ". Ainda sem vendas recentes para projetar a data.")}
        </p>
      </section>

      <div className="grid gap-3 md:grid-cols-2">
        <section className={cn(box, "flex flex-col gap-3 px-5 py-4")}>
          <div>
            <h3 className="titulo">Para onde vai cada livro de {money(r.price)}</h3>
            <p className="text-[13.5px] text-ink-muted">Preço {cfg.regularPrice ? "depois da pré-venda" : "atual"}, com as premissas de taxa e imposto.</p>
          </div>
          <SplitBar parts={[
            { label: "Seu lucro", value: Math.max(r.perUnit - r.unitCost, 0), color: SERIES[0] },
            { label: "Custo do livro", value: r.unitCost, color: SERIES[1] },
            { label: "Imposto", value: (r.price * cfg.taxPct) / 100, color: SERIES[2] },
            { label: "Taxa", value: Math.max(r.price - r.perUnit - (r.price * cfg.taxPct) / 100 - cfg.shippingAvg, 0), color: SERIES[3] },
            { label: "Frete", value: cfg.shippingAvg, color: SERIES[4] },
          ]} />
        </section>
        <section className={cn(box, "flex flex-col gap-3 px-5 py-4")}>
          <div>
            <h3 className="titulo">Tiragem {r.unitsPrinted > 0 ? `de ${r.unitsPrinted} exemplares` : ""}</h3>
            <p className="text-[13.5px] text-ink-muted">{r.toDeliver > 0 ? `${r.toDeliver} vendidos ainda a entregar.` : "Tudo entregue."}</p>
          </div>
          {r.unitsPrinted > 0 ? (
            <SplitBar format={(v) => `${v}`} total={r.unitsPrinted} restLabel="Em estoque" parts={[
              { label: "Vendidos", value: r.unitsSold, color: SERIES[0] },
              { label: "Dados de presente", value: r.unitsGiven, color: SERIES[1] },
            ]} />
          ) : <p className="text-[14.5px] text-ink-muted">Lance a gráfica com o número de exemplares.</p>}
        </section>
      </div>

      <div className="grid gap-3 md:grid-cols-[1.4fr_1fr_1fr]">
        <section className={cn(box, "flex flex-col gap-3 px-5 py-4")}>
          <h3 className="titulo">Vendas por dia</h3>
          <DailyBars data={daily} />
        </section>
        <section className={cn(box, "flex flex-col gap-3 px-5 py-4")}>
          <h3 className="titulo">Como pagaram</h3>
          <BarList rows={payRows} />
        </section>
        <section className={cn(box, "flex flex-col gap-3 px-5 py-4")}>
          <h3 className="titulo">Onde estão os leitores</h3>
          <BarList rows={ufRows} />
        </section>
      </div>

      <section className={cn(box, "px-5 py-4")}>
        <h3 className="titulo">Resultado até agora</h3>
        <dl className="mt-3 flex flex-col text-[15px]">
          {dre.map((d) => (
            <div key={d.label} className={cn("flex items-baseline justify-between py-1.5", d.total ? "border-t border-border font-semibold text-ink" : "text-ink-muted")}>
              <dt>{d.label}</dt>
              <dd className={cn("tabular-nums", d.total && d.value < 0 && "text-coral", d.total && d.value >= 0 && "text-money")}>
                {d.total ? money(d.value) : `− ${money(d.value)}`}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="vendas" className="flex scroll-mt-4 flex-col gap-2.5">
        <h3 className="titulo">Vendas ({r.unitsSold})</h3>
        {admin && (
        <AddForm title="+ Nova venda (site, Pix direto, evento)" action={addSale}>
          <Field label="Data"><Input type="date" name="soldAt" defaultValue={today} /></Field>
          <Field label="Comprador"><Input name="buyerName" required /></Field>
          <Field label="Canal"><Select name="channel" defaultValue="pix">{CHANNELS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</Select></Field>
          <Field label="Fase"><Select name="phase" defaultValue={cfg.regularPrice ? "venda" : "pre_venda"}><option value="pre_venda">Pré-venda</option><option value="venda">Venda normal</option></Select></Field>
          <Field label="Quantidade"><Input name="qty" type="number" min={1} defaultValue={1} /></Field>
          <Field label="Preço por livro"><Input name="unitPrice" inputMode="decimal" defaultValue={String(cfg.regularPrice ?? cfg.presalePrice).replace(".", ",")} /></Field>
          <Field label="Pagamento"><Select name="paymentMethod" defaultValue="pix"><option value="pix">Pix</option><option value="cartao">Cartão</option><option value="dinheiro">Dinheiro</option></Select></Field>
          <Field label="Frete pago (vazio = médio)"><Input name="shippingCost" inputMode="decimal" /></Field>
          <Field label="E-mail"><Input name="email" type="email" /></Field>
          <Field label="WhatsApp"><Input name="phone" /></Field>
          <Field label="Cidade/UF"><Input name="cityUf" /></Field>
          <Field label="Observação"><Input name="notes" /></Field>
        </AddForm>
        )}
        <div className={cn(box, "overflow-x-auto")}>
          <table className="w-full min-w-[860px] text-[14.5px]">
            <thead><tr className="border-b border-border text-ink-muted">
              <th className={th}>Data</th><th className={th}>Comprador</th><th className={th}>Canal</th><th className={th}>Fase</th>
              <th className={cn(th, "text-right")}>Qtd</th><th className={cn(th, "text-right")}>Valor</th><th className={cn(th, "text-right")}>Taxa</th><th className={cn(th, "text-right")}>Frete</th>
              <th className={th}>Entregue</th><th className={th}></th>
            </tr></thead>
            <tbody>
              {sales.map((s) => (
                <tr key={s.id} className="border-b border-border/70">
                  <td className={cn(td, "whitespace-nowrap")}>{dmy(s.soldAt)}</td>
                  <td className={td}>
                    <p className="font-medium text-ink">{s.buyerName}{s.orderCode ? <span className="ml-1.5 text-[13px] text-ink-faint">{s.orderCode}</span> : null}</p>
                    <p className="text-[13.5px] text-ink-muted">{[s.cityUf, s.email, s.phone].filter(Boolean).join(" · ")}</p>
                    {s.notes && <p className="text-[13.5px] text-ink-faint">{s.notes}</p>}
                  </td>
                  <td className={td}>{channelLabel(s.channel)}{s.paymentMethod ? <span className="text-ink-faint"> · {s.paymentMethod}</span> : null}</td>
                  <td className={td}>{s.phase === "pre_venda" ? "Pré-venda" : "Venda"}</td>
                  <td className={cn(td, "text-right tabular-nums")}>{s.qty}</td>
                  <td className={cn(td, "text-right tabular-nums")}>{money(s.qty * s.unitPrice)}</td>
                  <td className={cn(td, "text-right tabular-nums text-ink-muted")}>{money(saleFee(s, cfg))}{s.fee === null && s.channel === "site" ? "*" : ""}</td>
                  <td className={cn(td, "text-right tabular-nums text-ink-muted")}>{money(saleShipping(s, cfg))}</td>
                  <td className={td}>
                    {admin ? (
                    <IconAction action={toggleDelivered.bind(null, s.id, !s.delivered)} label={s.delivered ? "Marcar como não entregue" : "Marcar como entregue"}>
                      <span className={cn("flex h-5 w-5 items-center justify-center rounded border", s.delivered ? "border-money bg-money text-paper" : "border-border-strong")}>
                        {s.delivered && <Check className="h-3.5 w-3.5" />}
                      </span>
                    </IconAction>
                    ) : (
                      <span className={s.delivered ? "text-money" : "text-ink-muted"}>{s.delivered ? "Sim" : "Não"}</span>
                    )}
                  </td>
                  <td className={td}>{admin && <IconAction action={deleteSale.bind(null, s.id)} label="Excluir venda"><Trash2 className="h-3.5 w-3.5" /></IconAction>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[13px] text-ink-faint">* taxa estimada pelas premissas ({cfg.pixFeePct}% no Pix, {cfg.cardFeePct}% no cartão). Pix direto não paga taxa.</p>
      </section>

      <section className="flex flex-col gap-2.5">
        <h3 className="titulo">Livros dados ({r.unitsGiven})</h3>
        {admin && (
        <AddForm title="+ Livro dado de presente" action={addGiveaway}>
          <Field label="Data"><Input type="date" name="givenAt" defaultValue={today} /></Field>
          <Field label="Para quem"><Input name="recipient" required /></Field>
          <Field label="Quantidade"><Input name="qty" type="number" min={1} defaultValue={1} /></Field>
          <Field label="Frete pago"><Input name="shippingCost" inputMode="decimal" /></Field>
          <Field label="Motivo"><Input name="reason" placeholder="Parceria, influenciador, presente..." /></Field>
        </AddForm>
        )}
        {gifts.length > 0 && (
          <div className={cn(box, "overflow-x-auto")}>
            <table className="w-full min-w-[560px] text-[14.5px]">
              <thead><tr className="border-b border-border text-ink-muted"><th className={th}>Data</th><th className={th}>Para quem</th><th className={th}>Motivo</th><th className={cn(th, "text-right")}>Qtd</th><th className={cn(th, "text-right")}>Custo</th><th className={th}></th></tr></thead>
              <tbody>
                {gifts.map((g) => (
                  <tr key={g.id} className="border-b border-border/70">
                    <td className={td}>{dmy(g.givenAt)}</td><td className={td}>{g.recipient}</td><td className={cn(td, "text-ink-muted")}>{g.reason}</td>
                    <td className={cn(td, "text-right tabular-nums")}>{g.qty}</td>
                    <td className={cn(td, "text-right tabular-nums")}>{money(g.qty * r.unitCost + (g.shippingCost ?? 0))}</td>
                    <td className={td}>{admin && <IconAction action={deleteGiveaway.bind(null, g.id)} label="Excluir"><Trash2 className="h-3.5 w-3.5" /></IconAction>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-2.5">
        <h3 className="titulo">Investimento ({money(r.investment)})</h3>
        {admin && (
        <AddForm title="+ Novo custo (gráfica, revisão, capa, ISBN...)" action={addCost}>
          <Field label="Data"><Input type="date" name="paidAt" defaultValue={today} /></Field>
          <Field label="Categoria"><Select name="category" defaultValue="impressao">{COST_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</Select></Field>
          <Field label="Descrição"><Input name="description" required /></Field>
          <Field label="Valor"><Input name="amount" inputMode="decimal" required /></Field>
          <Field label="Exemplares (só impressão)"><Input name="units" type="number" min={1} /></Field>
        </AddForm>
        )}
        {costs.length > 0 && (
          <div className={cn(box, "overflow-x-auto")}>
            <table className="w-full min-w-[560px] text-[14.5px]">
              <thead><tr className="border-b border-border text-ink-muted"><th className={th}>Data</th><th className={th}>Categoria</th><th className={th}>Descrição</th><th className={cn(th, "text-right")}>Exemplares</th><th className={cn(th, "text-right")}>Valor</th><th className={th}></th></tr></thead>
              <tbody>
                {costs.map((c) => (
                  <tr key={c.id} className="border-b border-border/70">
                    <td className={td}>{dmy(c.paidAt)}</td><td className={td}>{categoryLabel(c.category)}</td><td className={td}>{c.description}</td>
                    <td className={cn(td, "text-right tabular-nums")}>{c.units ?? ""}</td><td className={cn(td, "text-right tabular-nums")}>{money(c.amount)}</td>
                    <td className={td}>{admin && <IconAction action={deleteCost.bind(null, c.id)} label="Excluir"><Trash2 className="h-3.5 w-3.5" /></IconAction>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {admin && (
      <section className="flex flex-col gap-2.5">
        <div>
          <h3 className="titulo">Premissas</h3>
          <p className="text-[14px] text-ink-muted">Ajuste com os números reais do Mercado Pago e do seu contador; todas as contas se refazem.</p>
        </div>
        <form action={saveSettings} className={cn(box, "grid grid-cols-2 gap-3 px-4 py-4 md:grid-cols-6")}>
          <Field label="Preço pré-venda"><Input name="presalePrice" inputMode="decimal" defaultValue={String(cfg.presalePrice).replace(".", ",")} /></Field>
          <Field label="Preço normal"><Input name="regularPrice" inputMode="decimal" defaultValue={cfg.regularPrice ? String(cfg.regularPrice).replace(".", ",") : ""} placeholder="A definir" /></Field>
          <Field label="Taxa Pix (%)"><Input name="pixFeePct" inputMode="decimal" defaultValue={String(cfg.pixFeePct).replace(".", ",")} /></Field>
          <Field label="Taxa cartão (%)"><Input name="cardFeePct" inputMode="decimal" defaultValue={String(cfg.cardFeePct).replace(".", ",")} /></Field>
          <Field label="Imposto (%)"><Input name="taxPct" inputMode="decimal" defaultValue={String(cfg.taxPct).replace(".", ",")} /></Field>
          <Field label="Frete médio por envio"><Input name="shippingAvg" inputMode="decimal" defaultValue={String(cfg.shippingAvg).replace(".", ",")} /></Field>
          <div className="col-span-2 md:col-span-6"><Button type="submit" size="sm">Salvar premissas</Button></div>
        </form>
      </section>
      )}
    </div>
  );
}
