import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { familyQueryKey } from "@/features/family/hooks";
import type { BudgetChanges, CycleRange, NewBudget } from "./api";
import { createBudget, defineBudgetCycle, getBudgetStatus, getCurrentCycle, updateBudget } from "./api";

export const budgetsQueryKey = ["budgets"] as const;

export function useBudgetStatus(date: string) {
  return useQuery({
    queryKey: [...budgetsQueryKey, date],
    queryFn: () => getBudgetStatus(date),
  });
}

export function useCreateBudget() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: NewBudget) => createBudget(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: budgetsQueryKey }),
  });
}

export function useUpdateBudget() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, changes }: { id: string; changes: BudgetChanges }) => updateBudget(id, changes),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: budgetsQueryKey }),
  });
}

export function useCurrentCycle() {
  return useQuery({
    queryKey: [...budgetsQueryKey, "cycle"],
    queryFn: getCurrentCycle,
  });
}

export function useDefineBudgetCycle() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (cycle: CycleRange) => defineBudgetCycle(cycle),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: budgetsQueryKey });
      queryClient.invalidateQueries({ queryKey: familyQueryKey });
    },
  });
}
