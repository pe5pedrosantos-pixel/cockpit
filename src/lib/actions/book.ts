"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { bookCosts, bookGiveaways, bookSales, bookSettings } from "@/lib/db/schema";
import { requireAdmin } from "@/lib/auth";
import { parseMoney } from "@/lib/finance";
import { todayISO } from "@/lib/format";

const str = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v ? v : null;
};
const num = (f: FormData, k: string) => {
  const n = parseMoney(str(f, k));
  return n === null ? null : n.toFixed(2);
};
const int = (f: FormData, k: string, def = 1) => {
  const n = parseInt(String(f.get(k) ?? ""), 10);
  return Number.isFinite(n) && n > 0 ? n : def;
};
const day = (f: FormData, k: string) => {
  const v = str(f, k);
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : todayISO();
};
const done = () => revalidatePath("/livro");

export async function addSale(f: FormData) {
  await requireAdmin();
  const buyerName = str(f, "buyerName");
  const unitPrice = num(f, "unitPrice");
  if (!buyerName || !unitPrice) return;
  await db.insert(bookSales).values({
    soldAt: day(f, "soldAt"),
    channel: str(f, "channel") ?? "site",
    phase: str(f, "phase") ?? "pre_venda",
    orderCode: str(f, "orderCode"),
    buyerName,
    email: str(f, "email"),
    phone: str(f, "phone"),
    cityUf: str(f, "cityUf"),
    qty: int(f, "qty"),
    unitPrice,
    paymentMethod: str(f, "paymentMethod"),
    fee: num(f, "fee"),
    shippingCost: num(f, "shippingCost"),
    notes: str(f, "notes"),
  });
  done();
}

export async function toggleDelivered(id: number, delivered: boolean) {
  await requireAdmin();
  await db.update(bookSales).set({ delivered }).where(eq(bookSales.id, id));
  done();
}

export async function deleteSale(id: number) {
  await requireAdmin();
  await db.delete(bookSales).where(eq(bookSales.id, id));
  done();
}

export async function addGiveaway(f: FormData) {
  await requireAdmin();
  const recipient = str(f, "recipient");
  if (!recipient) return;
  await db.insert(bookGiveaways).values({
    givenAt: day(f, "givenAt"),
    recipient,
    qty: int(f, "qty"),
    reason: str(f, "reason"),
    shippingCost: num(f, "shippingCost"),
    notes: str(f, "notes"),
  });
  done();
}

export async function deleteGiveaway(id: number) {
  await requireAdmin();
  await db.delete(bookGiveaways).where(eq(bookGiveaways.id, id));
  done();
}

export async function addCost(f: FormData) {
  await requireAdmin();
  const description = str(f, "description");
  const amount = num(f, "amount");
  if (!description || !amount) return;
  const units = parseInt(String(f.get("units") ?? ""), 10);
  await db.insert(bookCosts).values({
    paidAt: day(f, "paidAt"),
    category: str(f, "category") ?? "outros",
    description,
    amount,
    units: Number.isFinite(units) && units > 0 ? units : null,
  });
  done();
}

export async function deleteCost(id: number) {
  await requireAdmin();
  await db.delete(bookCosts).where(eq(bookCosts.id, id));
  done();
}

export async function saveSettings(f: FormData) {
  await requireAdmin();
  const values = {
    presalePrice: num(f, "presalePrice") ?? "44.90",
    regularPrice: num(f, "regularPrice"),
    pixFeePct: num(f, "pixFeePct") ?? "0",
    cardFeePct: num(f, "cardFeePct") ?? "0",
    taxPct: num(f, "taxPct") ?? "0",
    shippingAvg: num(f, "shippingAvg") ?? "0",
    updatedAt: new Date(),
  };
  const [row] = await db.select({ id: bookSettings.id }).from(bookSettings).limit(1);
  if (row) await db.update(bookSettings).set(values).where(eq(bookSettings.id, row.id));
  else await db.insert(bookSettings).values(values);
  done();
}
