import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { NumberInput } from "@/components/ui/number-input";
import type { BudgetChanges, BudgetStatus } from "@/features/budgets/api";
import { useUpdateBudget } from "@/features/budgets/hooks";

type Props = {
  budget: BudgetStatus;
  name: string;
  onClose: () => void;
};

export function BudgetEditDialog({ budget, name, onClose }: Props) {
  const { t } = useTranslation();
  const [amountLimit, setAmountLimit] = useState<number | undefined>(budget.amountLimit);
  const update = useUpdateBudget();
  const reactivating = budget.isPaused;
  const validLimit = amountLimit !== undefined && Number.isFinite(amountLimit) && amountLimit > 0;

  function save(changes: BudgetChanges) {
    update.mutate({ id: budget.id, changes }, { onSuccess: onClose });
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !update.isPending) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(reactivating ? "budgets.reactivateFor" : "budgets.limitFor", { name })}</DialogTitle>
          <DialogDescription>{t(reactivating ? "budgets.reactivateHelp" : "budgets.pauseHelp")}</DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={(event) => {
          event.preventDefault();
          if (!validLimit || update.isPending) return;
          save(reactivating ? { amountLimit, isPaused: false } : { amountLimit });
        }}>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="budget-edit-amount">{t("budgets.amountLabel")}</Label>
            <NumberInput id="budget-edit-amount" value={amountLimit} onChange={setAmountLimit} />
          </div>
          {update.isError && <p role="alert">{t("common.saveError")}</p>}
          <DialogFooter>
            {!reactivating && (
              <Button type="button" variant="ghost" className="sm:mr-auto" disabled={update.isPending} onClick={() => save({ isPaused: true })}>
                {t("budgets.pause")}
              </Button>
            )}
            <Button type="button" variant="outline" disabled={update.isPending} onClick={onClose}>
              {t("categories.cancel")}
            </Button>
            <Button type="submit" disabled={!validLimit || update.isPending}>
              {t(reactivating ? "budgets.reactivate" : "categories.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
