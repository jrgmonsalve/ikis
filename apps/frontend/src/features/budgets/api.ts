import { apiFetch } from "@/lib/api-client";

export type Budget = {
  id: string;
  familyId: string;
  categoryId: string;
  period: string;
  periodEnd: string;
  amountLimit: number;
  isPaused: boolean;
  createdAt: string;
};

export type BudgetStatus = {
  id: string;
  categoryId: string;
  period: string;
  periodEnd: string;
  amountLimit: number;
  isPaused: boolean;
  spent: number;
};

export type NewBudget = {
  categoryId: string;
  amountLimit: number;
};

export function getBudgetStatus(date: string): Promise<BudgetStatus[]> {
  return apiFetch<BudgetStatus[]>(`/budgets?date=${date}`);
}

export function createBudget(input: NewBudget): Promise<Budget> {
  return apiFetch<Budget>("/budgets", { method: "POST", body: input });
}

export type BudgetChanges = {
  amountLimit?: number;
  isPaused?: boolean;
};

export function updateBudget(id: string, changes: BudgetChanges): Promise<Budget> {
  return apiFetch<Budget>(`/budgets/${id}`, { method: "PATCH", body: changes });
}

export type CycleRange = {
  start: string;
  end: string;
};

export function defineBudgetCycle(cycle: CycleRange): Promise<CycleRange> {
  return apiFetch<CycleRange>("/budgets/cycle", { method: "PUT", body: cycle });
}

export function getCurrentCycle(): Promise<CycleRange> {
  return apiFetch<CycleRange>("/budgets/cycle");
}
