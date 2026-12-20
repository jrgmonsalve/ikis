import { useNavigate } from "react-router";
import type { FormEvent } from "react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NumberInput } from "@/components/ui/number-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAccounts } from "@/features/accounts/hooks";
import { flattenCategories } from "@/features/categories/flatten";
import { useCategoryTree } from "@/features/categories/hooks";
import type { Commitment } from "@/features/commitments/api";
import { useCommitments, useCreateCommitment, useMarkCommitmentPaid, useUnmarkCommitmentPaid, useUpdateCommitment } from "@/features/commitments/hooks";
import { ApiError } from "@/lib/api-client";
import { formatMoney } from "@/lib/format";

import { CategoryPicker } from "@/features/categories/CategoryPicker";

type DialogState = { mode: "create" } | { mode: "edit"; commitment: Commitment };

export function CommitmentsPage() {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const { data: commitments, isLoading } = useCommitments();
  const { data: accounts } = useAccounts();
  const { data: categories } = useCategoryTree();
  const createCommitment = useCreateCommitment();
  const updateCommitment = useUpdateCommitment();
  const markPaid = useMarkCommitmentPaid();
  const unmarkPaid = useUnmarkCommitmentPaid();
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [name, setName] = useState("");
  const [amountLimit, setAmountLimit] = useState<number | undefined>(undefined);
  const [dueDay, setDueDay] = useState("");
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [budgetError, setBudgetError] = useState<{ id: string; remaining: number } | null>(null);

  const activeAccounts = accounts?.filter((account) => account.archivedAt === null) ?? [];
  const flatCategories = categories ? flattenCategories(categories) : [];
  const accountName = (id: string) => accounts?.find((account) => account.id === id)?.name ?? id;
  const categoryName = (id: string) => flatCategories.find((category) => category.id === id)?.label ?? id;

  const selectedAccountId = accountId || (dialog?.mode === "create" && activeAccounts.length === 1 ? activeAccounts[0].id : "");
  const day = Number(dueDay);
  const validDay = Number.isInteger(day) && day >= 1 && day <= 31;
  const canSave = Boolean(name.trim() && amountLimit && amountLimit > 0 && validDay && selectedAccountId);

  function openCreate() {
    createCommitment.reset();
    updateCommitment.reset();
    setDialog({ mode: "create" });
    setName("");
    setAmountLimit(undefined);
    setDueDay("");
    setAccountId("");
    setCategoryId("");
  }

  function openEdit(commitment: Commitment) {
    if (commitment.loanNextPeriod) { navigate(`/loans/${commitment.id}`); return; }
    updateCommitment.reset();
    createCommitment.reset();
    unmarkPaid.reset();
    setDialog({ mode: "edit", commitment });
    setName(commitment.name);
    setAmountLimit(commitment.amountLimit);
    setDueDay(String(commitment.dueDay));
    setAccountId(commitment.accountId);
    setCategoryId(commitment.categoryId ?? "");
  }

  function close() {
    setDialog(null);
  }

  function toggleArchived(commitment: Commitment) {
    updateCommitment.mutate({ id: commitment.id, changes: { archived: commitment.archivedAt === null } }, { onSuccess: close });
  }

  function togglePaid(commitment: Commitment) {
    if (commitment.loanNextPeriod) { navigate(`/loans/${commitment.id}/pay`); return; }
    setBudgetError(null);
    if (commitment.paidThisPeriod) {
      unmarkPaid.mutate({ id: commitment.id, period: commitment.currentPeriod }, { onSuccess: close });
      return;
    }
    markPaid.mutate(
      { id: commitment.id, period: commitment.currentPeriod },
      {
        onError: (err) => {
          if (err instanceof ApiError && typeof err.body.remaining === "number") {
            setBudgetError({ id: commitment.id, remaining: err.body.remaining as number });
          }
        },
      },
    );
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canSave || !amountLimit) {
      return;
    }
    const resolvedCategoryId = categoryId || null;

    if (dialog?.mode === "create") {
      createCommitment.mutate(
        { name: name.trim(), amountLimit, dueDay: day, accountId: selectedAccountId, categoryId: resolvedCategoryId },
        { onSuccess: close },
      );
    } else if (dialog?.mode === "edit") {
      updateCommitment.mutate(
        { id: dialog.commitment.id, changes: { name: name.trim(), amountLimit, dueDay: day, accountId: selectedAccountId, categoryId: resolvedCategoryId } },
        { onSuccess: close },
      );
    }
  }

  const activeCommitments = commitments?.filter((commitment) => commitment.archivedAt === null) ?? [];
  const month = new Date().toISOString().slice(0, 7);
  const sections = [
    { label: "commitments.pending", items: activeCommitments.filter((item) => !item.paidThisPeriod) },
    { label: "commitments.paidThisMonth", items: activeCommitments.filter((item) => item.paidThisPeriod && item.currentPeriod === month) },
    { label: "commitments.paidAhead", items: activeCommitments.filter((item) => item.paidThisPeriod && item.currentPeriod !== month) },
  ];

  function dueDate(commitment: Commitment) {
    const [year, monthNumber] = commitment.currentPeriod.split("-").map(Number);
    const lastDay = new Date(year, monthNumber, 0).getDate();
    return new Intl.DateTimeFormat(i18n.language, { day: "numeric", month: "short" })
      .format(new Date(year, monthNumber - 1, Math.min(commitment.dueDay, lastDay)));
  }

  const archivedCommitments = commitments?.filter((commitment) => commitment.archivedAt !== null) ?? [];

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="font-heading text-2xl font-medium">{t("commitments.title")}</h1>
        <Button onClick={openCreate}>{t("commitments.add")}</Button>
      </div>

      {isLoading && <p className="text-muted-foreground">{t("common.loading")}</p>}
      {!isLoading && commitments?.length === 0 && <p className="text-muted-foreground">{t("commitments.empty")}</p>}

      {sections.filter((section) => section.items.length > 0).map((section) => (
        <section key={section.label} className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">{t(section.label)}</h2>
          <ul className="flex flex-col gap-2">
            {section.items.map((commitment) => (
              <li key={commitment.id} className="flex flex-col gap-2 rounded-xl border bg-card p-3">
                <div className="flex items-center justify-between gap-3">
                  <button className="min-w-0 break-words text-left font-semibold text-primary underline-offset-4 hover:underline" onClick={() => openEdit(commitment)}>{commitment.name}</button>
                  <span className="shrink-0 font-medium tabular-nums">{formatMoney(commitment.amountLimit, accounts?.find(a => a.id === commitment.accountId)?.currency ?? "COP")}</span>
                </div>
                <p className="text-sm text-muted-foreground">
                  {t("commitments.dueOn", { date: dueDate(commitment) })} · {accountName(commitment.accountId)}
                  {commitment.categoryId && ` · ${categoryName(commitment.categoryId)}`}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {!commitment.loanNextPeriod && (
                    <Button variant="outline" size="sm" aria-label={t("commitments.editNamed", { name: commitment.name })} onClick={() => openEdit(commitment)}>
                      {t("commitments.editAction")}
                    </Button>
                  )}
                  {commitment.paidThisPeriod ? (
                    <span className="ml-auto text-sm font-medium">{t("commitments.paid")}</span>
                  ) : (
                    <Button size="sm" className="ml-auto" disabled={markPaid.isPending} onClick={() => togglePaid(commitment)}>{t("commitments.markPaid")}</Button>
                  )}
                </div>
                {budgetError?.id === commitment.id && <p role="alert" className="text-sm text-destructive">
                  {t("movements.budgetExceeded", { remaining: formatMoney(budgetError.remaining, "COP") })}
                </p>}
                {markPaid.isError && markPaid.variables?.id === commitment.id && !budgetError && <p role="alert">{t("common.saveError")}</p>}
              </li>
            ))}
          </ul>
        </section>
      ))}

      {archivedCommitments.length > 0 && (
        <ul className="flex flex-col gap-2 opacity-60">
          {archivedCommitments.map((commitment) => (
            <li key={commitment.id} className="flex items-center justify-between rounded-xl border border-border bg-card p-3">
              <div>
                <p className="font-medium">
                  {commitment.name}
                  <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs font-normal text-muted-foreground">
                    {t("commitments.archivedBadge")}
                  </span>
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => openEdit(commitment)}>
                {t("commitments.edit")}
              </Button>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={dialog !== null} onOpenChange={(open) => !open && close()}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{dialog?.mode === "edit" ? dialog.commitment.name : t("commitments.add")}</DialogTitle>
          </DialogHeader>
          <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="commitment-name">{t("commitments.nameLabel")}</Label>
              <Input id="commitment-name" value={name} onChange={(event) => setName(event.target.value)} required autoFocus />
              {!name.trim() && <small>{t("commitments.needName")}</small>}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="commitment-amount">{t("commitments.amountLabel")}</Label>
              <NumberInput id="commitment-amount" value={amountLimit} onChange={setAmountLimit} />
              {!amountLimit && <small>{t("commitments.needAmount")}</small>}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="commitment-due-day">{t("commitments.monthlyDue")}</Label>
              <Input
                id="commitment-due-day"
                type="number"
                inputMode="numeric"
                min={1}
                max={31}
                value={dueDay}
                onChange={(event) => setDueDay(event.target.value)}
              />
              {!validDay && <small>{t("commitments.needDay")}</small>}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="payment-account">{t("commitments.accountLabel")}</Label>
              <Select value={selectedAccountId} onValueChange={(value) => setAccountId(value ?? "")}>
                <SelectTrigger id="payment-account" className="w-full">
                  <SelectValue placeholder={t("movements.selectAccount")}>
                    {(value: string) => accounts?.find((account) => account.id === value)?.name ?? t("movements.selectAccount")}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {activeAccounts.map((account) => (
                    <SelectItem key={account.id} value={account.id}>
                      {account.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {!selectedAccountId && <small>{t(accounts && !activeAccounts.length ? "commitments.needAccount" : "movements.selectAccount")}</small>}
            </div>
            <CategoryPicker options={flatCategories.filter((item) => !categories?.find((category) => category.id === item.id)?.loanId)}
              value={categoryId} onChange={setCategoryId} optional />
            {dialog?.mode === "edit" && (
              <div className="flex flex-col gap-2 border-t border-border pt-3">
                <Button type="button" variant="outline" onClick={() => toggleArchived(dialog.commitment)} disabled={updateCommitment.isPending}>
                  {dialog.commitment.archivedAt ? t("commitments.activate") : t("commitments.deactivate")}
                </Button>
              </div>
            )}
            {dialog?.mode === "edit" && dialog.commitment.paidThisPeriod && !dialog.commitment.archivedAt && (
              <Button type="button" variant="outline" disabled={unmarkPaid.isPending} onClick={() => togglePaid(dialog.commitment)}>{t("commitments.undoPaid")}</Button>
            )}
            {(createCommitment.isError || updateCommitment.isError || unmarkPaid.isError) && <p role="alert">{t("common.saveError")}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close}>
                {t("categories.cancel")}
              </Button>
              <Button type="submit" disabled={!canSave || createCommitment.isPending || updateCommitment.isPending}>
                {t("categories.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
