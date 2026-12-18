import { assertValidAmountLimit } from "../domain/budget";
import type { Budget } from "../domain/budget";
import type { BudgetChanges, BudgetRepository } from "../domain/budget-repository";
import { todayIsoDate } from "./ensure-current-cycle-budgets";

type Dependencies = {
  budgetRepository: BudgetRepository;
};

type UpdateBudgetInput = {
  familyId: string;
  id: string;
  changes: BudgetChanges;
  today?: string;
};

export const updateBudget = async (
  { budgetRepository }: Dependencies,
  { familyId, id, changes, today = todayIsoDate() }: UpdateBudgetInput,
): Promise<Budget> => {
  const existing = await budgetRepository.findById(familyId, id);
  if (!existing) {
    throw new Error("Budget not found");
  }

  if (changes.amountLimit !== undefined) {
    assertValidAmountLimit(changes.amountLimit);
  }
  if (changes.isPaused !== undefined && (today < existing.period || today > existing.periodEnd)) {
    throw new Error("Only budgets in the current cycle can be paused or reactivated");
  }

  return budgetRepository.update(familyId, id, changes);
};
