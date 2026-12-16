export class LoanError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409 = 400) { super(message); }
}

export function money(value: unknown, allowZero = false): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < (allowZero ? 0 : 1)) {
    throw new LoanError("invalidAmount");
  }
  return value;
}

export function date(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new LoanError("invalidDate");
  const instant = new Date(value + "T00:00:00Z");
  if (!Number.isFinite(instant.getTime()) || instant.toISOString().slice(0, 10) !== value) throw new LoanError("invalidDate");
  return value;
}

export function identifier(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) throw new LoanError("invalidData");
  return value;
}

export function newLoan(body: Record<string, unknown>) {
  const original = money(body.original);
  const openingBalance = money(body.openingBalance, true);
  if (openingBalance > original) throw new LoanError("invalidBalance");
  const rate = body.rate;
  const ratePeriod = body.ratePeriod;
  if (typeof rate !== "number" || !Number.isFinite(rate) || rate < 0 ||
      (ratePeriod !== "monthly" && ratePeriod !== "annual")) throw new LoanError("invalidRate");
  return { id: identifier(body.id), name: identifier(body.name).trim(), original, openingBalance,
    priorInterest: body.priorInterest == null ? null : money(body.priorInterest, true),
    rate, ratePeriod, installment: money(body.installment), firstDue: date(body.firstDue), accountId: identifier(body.accountId) };
}

export function splitPayment(balance: number, installment: number, body: Record<string, unknown>) {
  if (body.kind === "principal") {
    const principal = money(body.amount);
    if (principal > balance || (body.interest != null && body.interest !== 0) || body.period != null) throw new LoanError("invalidBalance");
    return { principal, interest: 0, period: null };
  }
  if (body.kind !== "installment" || body.amount != null) throw new LoanError("invalidData");
  const interest = money(body.interest, true);
  if (interest > installment) throw new LoanError("invalidInterest");
  const principal = Math.min(balance, installment - interest);
  money(principal + interest);
  return { principal, interest, period: identifier(body.period) };
}
