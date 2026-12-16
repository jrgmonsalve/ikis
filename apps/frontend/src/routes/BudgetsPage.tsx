import type { FormEvent } from "react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { NumberInput } from "@/components/ui/number-input";
import { Progress } from "@/components/ui/progress";
import { CategoryPicker } from "@/features/categories/CategoryPicker";
import { Link } from "react-router";
import { useBudgetStatus, useCreateBudget, useCurrentCycle, useUpdateBudget } from "@/features/budgets/hooks";
import { flattenCategories } from "@/features/categories/flatten";
import { useCategoryTree } from "@/features/categories/hooks";
import { formatMoney, todayDate } from "@/lib/format";

type DialogState = { mode: "create" } | { mode: "edit"; id: string; amountLimit: number };

export function BudgetsPage() {
  const { t } = useTranslation();
  const { data: status, isLoading } = useBudgetStatus(todayDate());
  const { data: currentCycle } = useCurrentCycle();
  const { data: categories } = useCategoryTree();
  const createBudget = useCreateBudget();
  const updateBudget = useUpdateBudget();
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [categoryId, setCategoryId] = useState("");
  const [amountLimit, setAmountLimit] = useState<number | undefined>(undefined);

  const flatCategories = categories ? flattenCategories(categories) : [];
  const categoryName = (id: string) => flatCategories.find((c) => c.id === id)?.label ?? id;
  const rootCategories = categories?.map((category) => ({ id: category.id, label: category.name })) ?? [];
  const budgetedCategoryIds = new Set(status?.map((b) => b.categoryId));
  const availableCategories = rootCategories.filter((c) => !budgetedCategoryIds.has(c.id));

  function openCreate() {
    createBudget.reset();
    setDialog({ mode: "create" });
    setCategoryId("");
    setAmountLimit(undefined);
  }

  function openEdit(id: string, current: number, category: string) {
    updateBudget.reset();
    setCategoryId(category);
    setDialog({ mode: "edit", id, amountLimit: current });
    setAmountLimit(current);
  }

  function close() {
    setDialog(null);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const amount = amountLimit;
    if (!dialog || !amount || amount <= 0) {
      return;
    }

    if (dialog.mode === "create") {
      if (!categoryId) {
        return;
      }
      createBudget.mutate({ categoryId, amountLimit: amount }, { onSuccess: close });
    } else {
      updateBudget.mutate({ id: dialog.id, amountLimit: amount }, { onSuccess: close });
    }
  }

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex flex-col">
          <h1 className="font-heading text-2xl font-medium">{t("budgets.title")}</h1>
          {currentCycle && (
            <p className="text-sm text-muted-foreground">
              {t("budgets.currentCycle", { start: currentCycle.start, end: currentCycle.end })}
            </p>
          )}
        </div>
        <Button onClick={openCreate}>{t("budgets.add")}</Button>
      </div>

      <Link to="/categories" className="self-start text-sm font-medium text-primary underline underline-offset-4">{t("categories.manage")}</Link>

      {isLoading && <p className="text-muted-foreground">{t("common.loading")}</p>}
      {!isLoading && status?.length === 0 && <p className="text-muted-foreground">{t("budgets.empty")}</p>}

      <ul className="flex flex-col gap-3">
        {status?.map((budget) => {
          const percent = Math.min(100, Math.round((budget.spent / budget.amountLimit) * 100));
          const overBudget = budget.spent > budget.amountLimit;
          return (
            <li key={budget.id} className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3">
              <div className="flex items-center justify-between">
                <span className="font-medium">{categoryName(budget.categoryId)}</span>
                <Button variant="ghost" size="sm" onClick={() => openEdit(budget.id, budget.amountLimit, budget.categoryId)}>
                  {t("budgets.editLimit")}
                </Button>
              </div>
              <p className="font-medium">{t(overBudget ? "budgets.over" : "budgets.remaining", { amount: formatMoney(Math.abs(budget.amountLimit - budget.spent), "COP") })}</p>
              <Progress value={percent} className={overBudget ? "[&_[data-slot=progress-indicator]]:bg-destructive" : ""}>
                <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-[10px] font-semibold text-white mix-blend-difference">
                  {percent}%
                </span>
              </Progress>
              <p className={`text-sm ${overBudget ? "text-destructive" : "text-muted-foreground"}`}>
                {t("budgets.spentOf", { spent: formatMoney(budget.spent, "COP"), limit: formatMoney(budget.amountLimit, "COP") })}
              </p>
            </li>
          );
        })}
      </ul>

      <Dialog open={dialog !== null} onOpenChange={(open) => !open && close()}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{dialog?.mode === "edit" ? t("budgets.limitFor", { name: categoryName(categoryId) }) : t("budgets.add")}</DialogTitle>
          </DialogHeader>
          <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
            {dialog?.mode === "create" && (
              <>
                <CategoryPicker options={availableCategories} value={categoryId} onChange={setCategoryId} />
                {categories && status && availableCategories.length === 0 && (
                  <p className="text-sm text-muted-foreground">{t(rootCategories.length ? "budgets.allAssigned" : "budgets.needCategory")}</p>
                )}
              </>
            )}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="budget-amount">{t("budgets.amountLabel")}</Label>
              <NumberInput id="budget-amount" value={amountLimit} onChange={setAmountLimit} autoFocus />
            </div>
            {(createBudget.isError || updateBudget.isError) && <p role="alert">{t("common.saveError")}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close}>
                {t("categories.cancel")}
              </Button>
              <Button type="submit" disabled={!amountLimit || (dialog?.mode === "create" && !categoryId) || createBudget.isPending || updateBudget.isPending}>
                {t("categories.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
