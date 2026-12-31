// Domain contract only. There is deliberately no provider, public handler or checkout switch.
export type Attempt = {
  id: string;
  merchant: string;
  reservation: string;
  quote: string;
  currency: "KES";
  amount: number;
  mode: "deposit" | "balance" | "full";
};
export type Settlement = {
  event: string;
  transaction: string;
  attempt: string;
  merchant: string;
  reservation: string;
  quote: string;
  currency: string;
  amount: number;
  state: "pending" | "failed" | "settled";
};
export interface HostedProvider {
  create(
    attempt: Readonly<Attempt>,
  ): Promise<{ redirect: URL; reference: string }>;
  // Adapter must authenticate raw bytes and verify actual status with the provider.
  verifyAndFetch(request: Request): Promise<Settlement | null>;
}
export type Account = {
  confirmed: boolean;
  quote: string;
  reservation: string;
  merchant: string;
  total: number;
  deposit: number;
  receipts: ReadonlyArray<{
    attempt: string;
    event: string;
    transaction: string;
    amount: number;
  }>;
};
export function paymentPlan(account: Account, mode: Attempt["mode"]) {
  const { confirmed, total, deposit, receipts } = account;
  if (
    !confirmed ||
    ![total, deposit, ...receipts.map((r) => r.amount)].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    ) ||
    total < 1 ||
    deposit > total
  )
    return null;
  const paid = receipts.reduce((sum, r) => sum + r.amount, 0);
  if (paid >= total) return null;
  if (mode === "deposit") return paid === 0 && deposit > 0 ? deposit : null;
  if (mode === "full") return paid === 0 ? total : null;
  return mode === "balance" && paid > 0 ? total - paid : null;
}
// Only pass authenticated events here. Persist results in a transaction with
// unique provider/event, transaction and attempt constraints before issuing receipts.
export function reconcile(
  account: Account,
  attempt: Attempt,
  event: Settlement | null,
) {
  if (
    !event ||
    !event.event ||
    !event.transaction ||
    !attempt.id ||
    !account.merchant ||
    event.merchant !== account.merchant ||
    attempt.merchant !== account.merchant ||
    event.attempt !== attempt.id ||
    event.quote !== account.quote ||
    event.reservation !== account.reservation ||
    attempt.quote !== account.quote ||
    attempt.reservation !== account.reservation ||
    event.currency !== "KES" ||
    attempt.currency !== event.currency ||
    event.amount !== attempt.amount
  )
    return { state: "review" } as const;
  const match = account.receipts.find(
    (r) =>
      r.event === event.event ||
      r.transaction === event.transaction ||
      r.attempt === event.attempt,
  );
  if (match)
    return {
      state:
        match.transaction === event.transaction &&
        match.attempt === event.attempt &&
        match.amount === event.amount
          ? "duplicate"
          : "review",
    } as const;
  if (event.amount !== paymentPlan(account, attempt.mode))
    return { state: "review" } as const;
  if (event.state !== "settled")
    return { state: event.state === "failed" ? "failed" : "pending" } as const;
  const receipt = {
    amount: event.amount,
    transaction: event.transaction,
    event: event.event,
    attempt: attempt.id,
  };
  const balance =
    account.total -
    account.receipts.reduce((n, r) => n + r.amount, 0) -
    receipt.amount;
  return {
    state: balance === 0 ? "paid" : "partially paid",
    receipt,
    balance,
  } as const;
}
