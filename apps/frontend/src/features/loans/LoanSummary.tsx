import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { Progress } from "@/components/ui/progress";
import { formatMoney } from "@/lib/format";
import { loanTotals, useLoans, type Loan } from "./api";

export function LoanSummary({ loan }: { loan: Loan }) {
  const { t, i18n } = useTranslation();
  const { principal, interest, total } = loanTotals(loan);
  const percent = principal * 100 / loan.original;
  const money = (amount: number) => formatMoney(amount, loan.currency);
  const metrics = [
    ["principalPaid", principal], ["balance", loan.balance],
    [loan.priorInterest === null ? "knownInterest" : "interestPaid", interest],
    [loan.priorInterest === null ? "knownTotal" : "totalPaid", total],
  ] as const;
  return <article className="grid gap-3 rounded-xl border bg-card p-4">
    <div className="flex items-baseline justify-between gap-3">
      <Link to={`/loans/${loan.id}`} className="font-semibold text-primary">{loan.name}</Link>
      <span className="text-sm">{money(loan.original)}</span>
    </div>
    <div className="grid gap-1">
      <p className="text-xs text-muted-foreground">{t("loans.progress", { percent: Math.floor(percent) })}</p>
      <Progress value={percent} aria-label={t("loans.principalPaid")} />
    </div>
    <dl className="grid grid-cols-2 gap-3">
      {metrics.map(([label,value]) => <div key={label}>
        <dt className="text-xs text-muted-foreground">{t("loans." + label)}</dt>
        <dd className="font-medium tabular-nums">{money(value)}</dd>
      </div>)}
    </dl>
    <p className="border-t pt-2 text-sm">{loan.archivedAt !== null ? t("loans.closed") :
      t("loans.next", { amount: money(loan.installment), date: new Date(loan.nextDue + "T12:00:00").toLocaleDateString(i18n.language, { dateStyle: "medium" }) })}</p>
  </article>;
}

export function LoansSection() {
  const { t } = useTranslation();
  const loans = useLoans();
  return <section className="grid gap-2">
    <div className="flex items-center justify-between">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("loans.title")}</h2>
      <Link className="py-2 text-sm font-medium text-primary" to="/loans/new">{t("loans.add")}</Link>
    </div>
    {loans.isLoading && <p>{t("common.loading")}</p>}
    {loans.isError && <p role="alert">{t("loans.loadError")}</p>}
    {loans.data?.length === 0 && <p className="text-sm text-muted-foreground">{t("loans.empty")}</p>}
    {loans.data?.map(loan => <LoanSummary key={loan.id} loan={loan} />)}
  </section>;
}
