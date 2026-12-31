import { z } from "zod";
export const scope = {
  route: "Itinerary and daily activities",
  stay: "Accommodation and meals",
  ride: "Vehicle, guide and pickup",
  fees: "Taxes, park fees and supplements",
  extras: "Exclusions and optional extras",
  basis: "Season, age, residency and rate assumptions",
  policy: "Cancellation terms and policy version",
};
export const fields = [
  ...Object.keys(scope),
  "items",
  "start",
  "finish",
  "deposit",
  "depositBy",
  "balanceBy",
  "daysValid",
];
export type Draft = Record<string, string>;
export type Terms = {
  start: string;
  finish: string;
  deposit: number;
  depositBy: string;
  balanceBy: string;
  adults: number;
  children: number;
  trip: string;
  scope: Draft;
};
export type Quote = {
  id: string;
  version: number;
  ref: string;
  created: string;
  items: string;
  total: number;
  expires: number;
  document: string | null;
  approved: string | null;
  outcome: string | null;
  reason: string | null;
  started: string | null;
};
function minor(raw: string) {
  if (!/^\d{1,11}(?:\.\d{1,2})?$/.test(raw)) return NaN;
  const [units, cents = ""] = raw.split(".");
  return Number(units) * 100 + Number(cents.padEnd(2, "0"));
}
export function prepareQuote(
  f: Draft,
  request: { trip: string; adults: number; children: number },
  today: string,
) {
  const items = f.items.split("\n").map((line) => {
    const [label, amount, ...extra] = line.split("|");
    return {
      label: label.trim(),
      amount: extra.length ? NaN : minor(amount?.trim() || ""),
    };
  });
  const total = items.reduce((sum, item) => sum + item.amount, 0);
  const { start, finish, depositBy, balanceBy } = f,
    deposit = minor(f.deposit);
  const days = Number(f.daysValid);
  const { trip, adults, children } = request;
  if (
    !trip ||
    !Number.isInteger(adults) ||
    !Number.isInteger(children) ||
    adults < 1 ||
    children < 0 ||
    items.length > 50 ||
    items.some((i) => !i.label || i.label.length > 160 || !(i.amount > 0)) ||
    !(total <= 1e12) ||
    !(deposit >= 0 && deposit <= total) ||
    !Number.isInteger(days) ||
    days < 1 ||
    days > 90 ||
    ![
      start,
      finish,
      ...(deposit ? [depositBy] : []),
      ...(deposit < total ? [balanceBy] : []),
    ].every((v) => z.iso.date().safeParse(v).success && v >= today) ||
    finish < start ||
    (deposit && depositBy > start) ||
    (deposit < total &&
      (balanceBy > start || (deposit && balanceBy < depositBy))) ||
    Object.keys(scope).some((k) => !f[k] || f[k].length > 2000)
  )
    return null;
  const doc: Terms = {
    trip,
    adults,
    children,
    start,
    finish,
    deposit,
    depositBy: deposit ? depositBy : "",
    balanceBy: deposit < total ? balanceBy : "",
    scope: Object.fromEntries(Object.keys(scope).map((k) => [k, f[k]])),
  };
  const cutoff = [
    start,
    doc.depositBy || start,
    doc.balanceBy || start,
  ].sort()[0];
  return {
    items,
    total,
    doc,
    days,
    cutoff: Date.parse(cutoff + "T23:59:59+03:00") / 1000,
  };
}
