/**
 * Contas do livro: receita, custos, margens e ponto de equilíbrio.
 * Tudo calculado a partir das vendas, brindes, custos e premissas lançados.
 */

export interface BookSale {
  id: number;
  soldAt: string;
  channel: string;
  phase: string;
  orderCode: string | null;
  buyerName: string;
  email: string | null;
  phone: string | null;
  cityUf: string | null;
  qty: number;
  unitPrice: number;
  paymentMethod: string | null;
  fee: number | null;
  shippingCost: number | null;
  delivered: boolean;
  notes: string | null;
}

export interface BookGiveaway {
  id: number;
  givenAt: string;
  recipient: string;
  qty: number;
  reason: string | null;
  shippingCost: number | null;
  notes: string | null;
}

export interface BookCost {
  id: number;
  paidAt: string;
  category: string;
  description: string;
  amount: number;
  units: number | null;
}

export interface BookSettings {
  presalePrice: number;
  regularPrice: number | null;
  pixFeePct: number;
  cardFeePct: number;
  taxPct: number;
  shippingAvg: number;
}

export const COST_CATEGORIES = [
  { key: "impressao", label: "Impressão (gráfica)" },
  { key: "revisao", label: "Revisão e edição" },
  { key: "design", label: "Capa e diagramação" },
  { key: "isbn", label: "ISBN e registro" },
  { key: "embalagem", label: "Embalagem" },
  { key: "marketing", label: "Divulgação" },
  { key: "outros", label: "Outros" },
] as const;

export const categoryLabel = (k: string) =>
  COST_CATEGORIES.find((c) => c.key === k)?.label ?? k;

export const CHANNELS = [
  { key: "site", label: "Site (Mercado Pago)" },
  { key: "pix", label: "Pix direto" },
  { key: "outro", label: "Outro" },
] as const;

export const channelLabel = (k: string) => CHANNELS.find((c) => c.key === k)?.label ?? k;

/** Taxa da venda: a real, se lançada; senão a estimada (só o site passa pelo Mercado Pago). */
export function saleFee(s: BookSale, cfg: BookSettings) {
  if (s.fee !== null) return s.fee;
  if (s.channel !== "site") return 0;
  const gross = s.qty * s.unitPrice;
  const pct = s.paymentMethod === "pix" ? cfg.pixFeePct : cfg.cardFeePct;
  return (gross * pct) / 100;
}

/** Frete pago por você: o real, se lançado; senão o médio (só vendas do site têm envio). */
export function saleShipping(s: BookSale, cfg: BookSettings) {
  if (s.shippingCost !== null) return s.shippingCost;
  return s.channel === "site" ? cfg.shippingAvg * s.qty : 0;
}

const addDays = (iso: string, n: number) => {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export function summarize(
  sales: BookSale[],
  gifts: BookGiveaway[],
  costs: BookCost[],
  cfg: BookSettings,
  today: string
) {
  const print = costs.filter((c) => (c.units ?? 0) > 0);
  const unitsPrinted = print.reduce((s, c) => s + (c.units ?? 0), 0);
  const printCost = print.reduce((s, c) => s + c.amount, 0);
  const unitCost = unitsPrinted > 0 ? printCost / unitsPrinted : 0;
  const investment = costs.reduce((s, c) => s + c.amount, 0);
  const otherCosts = investment - printCost;

  const unitsPre = sales.filter((s) => s.phase === "pre_venda").reduce((a, s) => a + s.qty, 0);
  const unitsRegular = sales.filter((s) => s.phase !== "pre_venda").reduce((a, s) => a + s.qty, 0);
  const unitsSold = unitsPre + unitsRegular;
  const unitsGiven = gifts.reduce((a, g) => a + g.qty, 0);

  const revenue = sales.reduce((a, s) => a + s.qty * s.unitPrice, 0);
  const fees = sales.reduce((a, s) => a + saleFee(s, cfg), 0);
  const taxes = (revenue * cfg.taxPct) / 100;
  const shipping = sales.reduce((a, s) => a + saleShipping(s, cfg), 0);
  const giftShipping = gifts.reduce((a, g) => a + (g.shippingCost ?? 0), 0);
  const giftBooksCost = unitsGiven * unitCost;

  const cogs = unitsSold * unitCost;
  const grossProfit = revenue - cogs;
  const netProfit =
    revenue - cogs - fees - taxes - shipping - giftBooksCost - giftShipping - otherCosts;

  // caixa: o que entrou líquido menos tudo o que saiu (inclusive a tiragem inteira)
  const netIn = revenue - fees - taxes - shipping;
  const cash = netIn - investment - giftShipping;
  const recovered = investment + giftShipping > 0 ? netIn / (investment + giftShipping) : 0;

  // quanto cada próximo livro deixa no caixa (no preço que estiver valendo)
  const price = cfg.regularPrice ?? cfg.presalePrice;
  const feeRate = revenue > 0 ? fees / revenue : cfg.cardFeePct / 100;
  const perUnit = price - price * feeRate - (price * cfg.taxPct) / 100 - cfg.shippingAvg;
  const unitsToBreakeven = cash >= 0 ? 0 : perUnit > 0 ? Math.ceil(-cash / perUnit) : null;

  // ritmo: livros por dia nos últimos 14 dias
  const since = addDays(today, -13);
  const recent = sales.filter((s) => s.soldAt >= since).reduce((a, s) => a + s.qty, 0);
  const pace = recent / 14;
  const breakevenDate =
    unitsToBreakeven && pace > 0 ? addDays(today, Math.ceil(unitsToBreakeven / pace)) : null;

  const stock = unitsPrinted > 0 ? unitsPrinted - unitsSold - unitsGiven : null;

  return {
    unitsPrinted, printCost, unitCost, investment, otherCosts,
    unitsPre, unitsRegular, unitsSold, unitsGiven, stock,
    revenue, fees, taxes, shipping, giftShipping, giftBooksCost, cogs,
    grossProfit, grossMargin: revenue > 0 ? grossProfit / revenue : 0,
    netProfit, netMargin: revenue > 0 ? netProfit / revenue : 0,
    netIn, cash, recovered, price, perUnit, unitsToBreakeven, pace, breakevenDate,
    toDeliver: sales.filter((s) => !s.delivered).reduce((a, s) => a + s.qty, 0),
  };
}

export const pct = (v: number) =>
  (v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";
