import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";

export type LoanPayment = {
  id: string; period: string | null; occurredAt: string; accountId: string; principal: number; interest: number;
};
export type Loan = {
  id: string; name: string; currency: string; original: number; openingBalance: number; balance: number;
  priorInterest: number | null; rate: number; ratePeriod: "monthly" | "annual"; firstDue: string;
  nextDue: string; nextPeriod: string; installment: number; accountId: string; archivedAt: number | null;
  categoryId: string | null;
  payments: LoanPayment[];
};
export function useLoans() {
  return useQuery({ queryKey: ["loans"], queryFn: () => apiFetch<Loan[]>("/loans") });
}

type Change = { path: string; method: "POST" | "PATCH" | "DELETE"; body?: object };
export function useLoanChange() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ path, method, body }: Change) => apiFetch("/loans" + path, { method, body }),
    onSuccess: () => Promise.all(["loans","accounts","commitments","transactions","budgets","categories"].map(key =>
      client.invalidateQueries({ queryKey: [key] }))),
  });
}

export function loanTotals(loan: Loan) {
  const principal = loan.original - loan.balance;
  const trackedPrincipal = loan.openingBalance - loan.balance;
  const interest = loan.payments.reduce((sum, payment) => sum + payment.interest, loan.priorInterest ?? 0);
  return { principal, interest, total: interest + (loan.priorInterest === null ? trackedPrincipal : principal) };
}
