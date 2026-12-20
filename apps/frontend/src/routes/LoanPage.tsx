import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAccounts } from "@/features/accounts/hooks";
import { useBudgetStatus } from "@/features/budgets/hooks";
import { LoanSummary } from "@/features/loans/LoanSummary";
import { type Loan, useLoanChange, useLoans } from "@/features/loans/api";
import { ApiError } from "@/lib/api-client";
import { formatMoney, todayDate } from "@/lib/format";

const selectClass = "h-11 w-full rounded-lg border border-input bg-background px-3 text-base";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid gap-1.5 text-sm font-medium">{label}{children}</label>;
}

function AccountField({ initial, currency }: { initial?: string; currency?: string }) {
  const { t } = useTranslation();
  const { data } = useAccounts();
  const [selected, setSelected] = useState<string>();
  const accounts = data?.filter(account => account.archivedAt === null && (!currency || account.currency === currency)) ?? [];
  const preferred = accounts.find(account => account.id === initial)?.id;
  return <Field label={t("movements.account")}>
    <select className={selectClass} required name="accountId" value={selected ?? preferred ?? (accounts.length === 1 ? accounts[0].id : "")} onChange={e => setSelected(e.target.value)}>
      <option value="">{t("movements.selectAccount")}</option>
      {accounts.map(account => <option key={account.id} value={account.id}>{account.name} · {account.currency}</option>)}
    </select>
    {data && !accounts.length && <span className="text-muted-foreground">{t("commitments.needAccount")}</span>}
  </Field>;
}

function SaveError({ error }: { error: Error | null }) {
  const { t } = useTranslation();
  if (!error) return null;
  const key = error instanceof ApiError ? "loans.errors." + error.body.error : "";
  return <p role="alert" className="text-sm text-destructive">{t(key, { defaultValue: t("common.saveError") })}</p>;
}

export function NewLoanPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const mutation = useLoanChange();
  const [id] = useState(() => crypto.randomUUID());
  const [original, setOriginal] = useState("");
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const opening = data.get("openingBalance");
    const prior = data.get("priorInterest");
    mutation.mutate({ path: "", method: "POST", body: {
      id, name: data.get("name"), original: Number(original), openingBalance: opening === "" ? Number(original) : Number(opening),
      priorInterest: prior === "" ? null : Number(prior), rate: Number(data.get("rate")), ratePeriod: data.get("ratePeriod"),
      firstDue: data.get("firstDue"), installment: Number(data.get("installment")), accountId: data.get("accountId"),
    } }, { onSuccess: () => navigate("/loans/" + id, { replace: true }) });
  }
  return <div className="mx-auto grid max-w-lg gap-4">
    <Link className="text-sm text-primary" to="/">{t("nav.home")}</Link>
    <h1 className="font-heading text-2xl">{t("loans.add")}</h1>
    <form onSubmit={save} className="grid gap-4">
      <Field label={t("loans.name")}><Input name="name" required maxLength={140} autoFocus /></Field>
      <Field label={t("loans.original")}><Input type="number" inputMode="numeric" min="1" required value={original} onChange={e => setOriginal(e.target.value)} /></Field>
      <Field label={t("loans.opening")}><Input type="number" inputMode="numeric" name="openingBalance" placeholder={original} min="0" max={original || undefined} /></Field>
      <Field label={t("loans.priorInterest")}><Input type="number" inputMode="numeric" name="priorInterest" min="0" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("loans.rate")}><Input name="rate" type="number" min="0" step="any" required /></Field>
        <Field label={t("loans.ratePeriod")}><select className={selectClass} name="ratePeriod" defaultValue="monthly">
          <option value="monthly">{t("loans.monthly")}</option><option value="annual">{t("loans.annual")}</option>
        </select></Field>
      </div>
      <Field label={t("loans.installment")}><Input type="number" min="1" name="installment" required /></Field>
      <Field label={t("loans.firstDue")}><Input type="date" name="firstDue" required /></Field>
      <AccountField />
      <p className="text-sm text-muted-foreground">{t("loans.createsCommitment")}</p>
      <SaveError error={mutation.error} />
      <Button type="submit" disabled={mutation.isPending}>{t("loans.create")}</Button>
    </form>
  </div>;
}

type PaymentMode = "installment" | "principal" | "edit";
type Mode = "view" | "budget" | PaymentMode;

function LoanBudgetForm({ loan, limit, close }: { loan: Loan; limit: number; close: () => void }) {
  const { t } = useTranslation();
  const change = useLoanChange();
  const [amount, setAmount] = useState("");
  const amountLimit = Number(amount);
  const valid = Number.isSafeInteger(amountLimit) && amountLimit > limit;

  return <form className="grid gap-3 rounded-xl border bg-card p-4" onSubmit={(event) => {
    event.preventDefault();
    if (valid && !change.isPending) {
      change.mutate({ path: `/${loan.id}/budget`, method: "PATCH", body: { amountLimit } }, { onSuccess: close });
    }
  }}>
    <Field label={t("loans.increaseBudget")}>
      <Input type="number" inputMode="numeric" min={limit + 1} value={amount} onChange={(event) => setAmount(event.target.value)} autoFocus required />
    </Field>
    <p className="text-sm text-muted-foreground">{t("loans.budgetIncreaseHelp")}</p>
    <SaveError error={change.error} />
    <div className="flex gap-2">
      <Button type="submit" disabled={!valid || change.isPending}>{t("categories.save")}</Button>
      <Button type="button" variant="outline" onClick={close}>{t("categories.cancel")}</Button>
    </div>
  </form>;
}

function PaymentForm({ loan, mode, close }: { loan: Loan; mode: PaymentMode; close: () => void }) {
  const { t } = useTranslation();
  const change = useLoanChange();
  const [requestId] = useState(() => crypto.randomUUID());
  const [value,setValue] = useState("");
  const interest = mode === "installment" ? Number(value) : 0;
  const principal = mode === "principal" ? Number(value) : Math.min(loan.balance, loan.installment - interest);
  const valid = value !== "" && Number.isSafeInteger(principal) && Number.isSafeInteger(interest) &&
    principal >= 0 && principal <= loan.balance && interest >= 0 && principal + interest > 0;
  const money = (amount: number) => formatMoney(amount, loan.currency);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const accountId = data.get("accountId");
    if (mode === "edit") {
      change.mutate({ path: "/" + loan.id, method: "PATCH", body: { accountId, installment: Number(data.get("installment")) } }, { onSuccess: close });
    } else if (valid) {
      const split = mode === "principal" ? { amount: principal } : { interest, period: loan.nextPeriod };
      change.mutate({ path: "/" + loan.id + "/payments", method: "POST", body: {
        id: requestId, kind: mode, accountId, expectedBalance: loan.balance, expectedInstallment: loan.installment, occurredAt: data.get("occurredAt"), ...split,
      } }, { onSuccess: close });
    }
  }
  return <form onSubmit={submit} className="grid gap-3 rounded-xl border bg-card p-4">
    <h2 className="font-semibold">{t(mode === "edit" ? "loans.edit" : mode === "principal" ? "loans.extra" : "loans.pay")}</h2>
    {mode === "edit" ? <Field label={t("loans.installment")}><Input type="number" name="installment" min="1" defaultValue={loan.installment} required /></Field> : <>
      {mode === "installment" && <p>{t("loans.next", { amount: money(loan.installment), date: loan.nextDue })}</p>}
      <Field label={t(mode === "principal" ? "loans.extraAmount" : "loans.statementInterest")}>
        <Input type="number" min={mode === "principal" ? 1 : 0} max={mode === "principal" ? loan.balance : loan.installment} required autoFocus value={value} onChange={e => setValue(e.target.value)} />
      </Field>
      <Field label={t("loans.paidDate")}><Input name="occurredAt" type="date" required defaultValue={todayDate()} /></Field>
    </>}
    <AccountField initial={loan.accountId} currency={loan.currency} />
    {mode === "edit" && !loan.categoryId && <p className="text-sm text-muted-foreground">{t("loans.enableBudgetHelp")}</p>}
    {mode !== "edit" && valid && <div className="grid gap-1 text-sm" aria-live="polite">
      <p>{t("loans.paymentSplit", { amount: money(principal + interest), principal: money(principal), interest: money(interest) })}</p>
      <strong>{t("loans.after", { amount: money(loan.balance - principal) })}</strong>
    </div>}
    <SaveError error={change.error} />
    <div className="flex gap-2">
      <Button type="submit" disabled={change.isPending || (mode !== "edit" && !valid)}>{t("categories.save")}</Button>
      <Button type="button" variant="outline" onClick={close}>{t("categories.cancel")}</Button>
    </div>
  </form>;
}

function LoanDetail({ loan, initialMode }: { loan: Loan; initialMode: Mode }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [mode,setMode] = useState<Mode>(initialMode);
  const change = useLoanChange();
  const accounts = useAccounts();
  const { data: budgets } = useBudgetStatus(todayDate());
  const budget = budgets?.find((item) => item.categoryId === loan.categoryId);
  const money = (n: number) => formatMoney(n, loan.currency);
  function finish() {
    setMode("view");
    if (initialMode === "installment") navigate("/loans/" + loan.id, { replace: true });
  }
  return <div className="mx-auto grid max-w-lg gap-4">
    <Link to="/" className="text-sm text-primary">{t("nav.home")}</Link>
    <h1 className="font-heading text-2xl">{t("loans.detail")}</h1>
    <LoanSummary loan={loan} />
    <p className="text-sm">{t("loans.rate")}: {new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 8 }).format(loan.rate)} % · {t("loans." + loan.ratePeriod)}</p>
    {budget && !budget.isPaused && (
      <p className="text-sm">{t("loans.budgetSummary", { limit: money(budget.amountLimit), available: money(budget.amountLimit - budget.spent) })}</p>
    )}
    {loan.archivedAt === null && (mode === "budget" && budget ? <LoanBudgetForm loan={loan} limit={budget.amountLimit} close={finish} /> :
      mode !== "view" && mode !== "budget" ? <PaymentForm key={mode} loan={loan} mode={mode} close={finish} /> :
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setMode("installment")}>{t("loans.pay")}</Button>
        {loan.balance > 0 && <Button variant="outline" onClick={() => setMode("principal")}>{t("loans.extra")}</Button>}
        <Button variant="ghost" onClick={() => setMode("edit")}>{t("loans.edit")}</Button>
        {budget && <Button variant="outline" onClick={() => setMode("budget")}>{t("loans.increaseBudget")}</Button>}
        {loan.balance === 0 && <Button variant="outline" disabled={change.isPending} onClick={() => {
          if (window.confirm(t("loans.confirmClose"))) change.mutate({ path: "/" + loan.id + "/close", method: "POST" });
        }}>{t("loans.close")}</Button>}
      </div>)}
    <SaveError error={change.error} />
    <h2 className="font-semibold">{t("loans.history")}</h2>
    {!loan.payments.length && <p className="text-sm text-muted-foreground">{t("loans.emptyHistory")}</p>}
    {loan.payments.map(payment => <article key={payment.id} className="grid gap-1 rounded-xl border bg-card p-3 text-sm">
      <strong>{t(payment.period ? "loans.installment" : "loans.extra")} · {money(payment.principal + payment.interest)}</strong>
      <span>{payment.occurredAt} · {accounts.data?.find(a => a.id === payment.accountId)?.name}</span>
      {payment.period && <span>{t("loans.period", { period: payment.period })}</span>}
      <span>{t("loans.principalPaid")} {money(payment.principal)} · {t("loans.interestPaid")} {money(payment.interest)}</span>
      <Button variant="ghost" size="sm" className="justify-self-end" disabled={change.isPending} onClick={() => {
        if (window.confirm(t("loans.confirmUndo"))) change.mutate({ path: "/" + loan.id + "/payments/" + payment.id, method: "DELETE" });
      }}>{t("commitments.undoPaid")}</Button>
    </article>)}
  </div>;
}

export function LoanPage({ pay = false }: { pay?: boolean }) {
  const { id } = useParams();
  const { t } = useTranslation();
  const loans = useLoans();
  const loan = loans.data?.find(item => item.id === id);
  if (loans.isLoading) return <p>{t("common.loading")}</p>;
  if (!loan) return <p role="alert">{t(loans.isError ? "loans.loadError" : "loans.errors.notFound")}</p>;
  return <LoanDetail key={id + String(pay)} loan={loan} initialMode={pay ? "installment" : "view"} />;
}
