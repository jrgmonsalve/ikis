import { Pencil } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { BudgetStatus } from "@/features/budgets/api";
import { sortBudgetStatusByExecution } from "@/features/budgets/summary";
import { formatMoney } from "@/lib/format";
import { BudgetEditDialog } from "./BudgetEditDialog";

type BudgetStatusListProps = {
  budgetStatus: BudgetStatus[] | undefined;
  isLoading: boolean;
  categoryName: (id: string) => string;
  categoryLoan?: (id: string) => string | null | undefined;
};

export function BudgetStatusList({ budgetStatus, isLoading, categoryName, categoryLoan }: BudgetStatusListProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<BudgetStatus | null>(null);
  const orderedBudgetStatus = sortBudgetStatusByExecution(budgetStatus?.filter((budget) => !budget.isPaused) ?? []);

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{t("dashboard.budgetThisMonth")}</h2>
        <Link to="/budgets" className="text-sm font-medium text-primary">
          {t("dashboard.viewAll")}
        </Link>
      </div>
      {isLoading && <p className="text-sm text-muted-foreground">{t("common.loading")}</p>}
      {!isLoading && budgetStatus && orderedBudgetStatus.length === 0 && (
        <p className="text-sm text-muted-foreground">{t(budgetStatus.length > 0 ? "budgets.noActive" : "budgets.empty")}</p>
      )}
      <ul className="flex flex-col gap-2">
        {orderedBudgetStatus.map((budget) => {
          const percent = Math.min(100, Math.round((budget.spent / budget.amountLimit) * 100));
          const loanId = categoryLoan?.(budget.categoryId);
          return (
            <li key={budget.id} className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3">
              <div className="flex items-center gap-2">
                <span className="mr-auto min-w-0 break-words">{categoryName(budget.categoryId)}</span>
                <span className="text-right font-medium tabular-nums">
                  {formatMoney(budget.amountLimit - budget.spent, "COP")} / {formatMoney(budget.amountLimit, "COP")}
                </span>
                {loanId ? <Link className="text-sm text-primary underline" to={`/loans/${loanId}`}>{t("loans.viewLoan")}</Link> : <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("budgets.limitFor", { name: categoryName(budget.categoryId) })}
                  onClick={() => setEditing(budget)}
                >
                  <Pencil aria-hidden="true" />
                </Button>}
              </div>
              <Progress value={percent} className="[&_[data-slot=progress-track]]:h-5">
                <span
                  className="pointer-events-none absolute inset-0 flex items-center justify-center bg-clip-text text-base leading-none font-bold text-transparent"
                  style={{
                    backgroundImage: `linear-gradient(to right, #fff 0%, #fff ${percent}%, var(--foreground) ${percent}%, var(--foreground) 100%)`,
                  }}
                >
                  {percent}%
                </span>
              </Progress>
            </li>
          );
        })}
      </ul>
      {editing && <BudgetEditDialog budget={editing} name={categoryName(editing.categoryId)} onClose={() => setEditing(null)} />}
    </section>
  );
}
