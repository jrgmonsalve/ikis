import { dueDateForPeriod } from "../../../commitments/domain/commitment";
import { ensureCurrentCycleBudgets, todayIsoDate } from "../../../budgets/application/ensure-current-cycle-budgets";
import { nextCycleAfter, type CycleRange } from "../../../budgets/domain/budget";
import { DrizzleBudgetRepository } from "../../../budgets/infrastructure/persistence/drizzle-budget-repository";
import { DrizzleFamilyRepository } from "../../../families/infrastructure/persistence/drizzle-family-repository";
import { createDb } from "../../../../shared/db";
import { date, identifier, LoanError, money, newLoan, splitPayment } from "../../domain/loan";

type LoanRow = {
  id: string; currency: string; name: string; original: number; openingBalance: number; balance: number; priorInterest: number | null;
  rate: number; ratePeriod: string; firstDue: string; nextPeriod: string; installment: number; accountId: string; archivedAt: number | null;
  categoryId: string | null;
};
type Payment = {
  id: string; loanId: string; principal: number; interest: number; period: string | null; occurredAt: string; accountId: string;
};

const loanQuery = `SELECT l.id,a.currency,c.name,l.original,l.opening_balance AS openingBalance,l.balance,l.prior_interest AS priorInterest,
  l.rate,l.rate_period AS ratePeriod,l.first_due AS firstDue,c.loan_next_period AS nextPeriod,
  c.amount_limit AS installment,c.account_id AS accountId,c.archived_at AS archivedAt,c.category_id AS categoryId
  FROM loans l JOIN commitments c ON c.id=l.id AND c.family_id=l.family_id JOIN accounts a ON a.id=c.account_id AND a.family_id=l.family_id WHERE l.family_id=?`;

const remainingBudgetSql = `COALESCE((SELECT b.amount_limit FROM budgets b
  WHERE b.family_id=c.family_id AND b.category_id=c.category_id AND b.period=? AND b.is_paused=0),
  CASE WHEN ? THEN c.amount_limit ELSE 0 END)
  + COALESCE((SELECT SUM(t.amount) FROM transactions t
    WHERE t.family_id=c.family_id AND t.category_id=c.category_id AND t.amount<0
      AND t.deleted_at IS NULL AND t.occurred_at BETWEEN ? AND ?),0)`;

export class LoanRepository {
  constructor(private readonly db: D1Database, private readonly family: string) {}

  async list() {
    const [rows, payments] = await this.db.batch([
      this.db.prepare(loanQuery + " ORDER BY c.archived_at IS NOT NULL, c.created_at DESC").bind(this.family),
      this.db.prepare(`SELECT p.id,p.loan_id AS loanId,p.period,p.principal,p.interest,t.occurred_at AS occurredAt,t.account_id AS accountId
        FROM loan_payments p JOIN transactions t ON p.id=t.id AND p.family_id=t.family_id
        WHERE p.family_id=? AND t.deleted_at IS NULL ORDER BY t.occurred_at DESC,t.created_at DESC`).bind(this.family),
    ]);
    if (!rows || !payments) throw new Error("Missing loan query results");
    return (rows.results as LoanRow[]).map(row => ({
      ...row, nextDue: dueDateForPeriod(Number(row.firstDue.slice(8)), row.nextPeriod),
      payments: (payments.results as Payment[]).filter(p => p.loanId === row.id),
    }));
  }

  async get(id: string) {
    const loan = await this.db.prepare(loanQuery + " AND l.id=?").bind(this.family,id).first<LoanRow>();
    if (!loan) throw new LoanError("notFound", 404);
    return loan;
  }

  private async activeAccount(id: string, currency?: string) {
    const account = await this.db.prepare("SELECT currency FROM accounts WHERE family_id=? AND id=? AND archived_at IS NULL").bind(this.family,id).first<{ currency: string }>();
    if (currency && account && account.currency !== currency) throw new LoanError("currencyMismatch");
    if (!account) throw new LoanError("accountUnavailable", 404);
  }

  private async currentCycle() {
    const db = createDb(this.db);
    const family = await new DrizzleFamilyRepository(db).findById(this.family);
    if (!family) throw new LoanError("notFound", 404);
    const repository = new DrizzleBudgetRepository(db);
    const { cycle } = await ensureCurrentCycleBudgets(repository, this.family, family, todayIsoDate());
    return { cycle, endDay: family.budgetCycleEndDay };
  }

  private provisionBudget(id: string, name: string, installment: number, cycle: CycleRange, existingLoan = false) {
    const createCategory = existingLoan
      ? this.db.prepare(`INSERT INTO categories (id,family_id,name,created_at,loan_id)
          SELECT id,family_id,name,?,id FROM commitments WHERE family_id=? AND id=? AND archived_at IS NULL`)
        .bind(Date.now(), this.family, id)
      : this.db.prepare("INSERT INTO categories (id,family_id,name,created_at,loan_id) VALUES (?,?,?,?,?)")
        .bind(id, this.family, name, Date.now(), id);
    return [
      createCategory,
      this.db.prepare("INSERT INTO budgets (id,family_id,category_id,period,period_end,amount_limit,created_at) VALUES (?,?,?,?,?,?,?)")
        .bind(crypto.randomUUID(), this.family, id, cycle.start, cycle.end, installment, Date.now()),
    ];
  }

  async create(body: Record<string, unknown>) {
    const loan = newLoan(body);
    await this.activeAccount(loan.accountId);
    const { cycle } = await this.currentCycle();
    await this.db.batch([
      ...this.provisionBudget(loan.id, loan.name, loan.installment, cycle),
      this.db.prepare(`INSERT INTO commitments (id,family_id,name,amount_limit,due_day,account_id,created_at,loan_next_period,category_id)
        VALUES (?,?,?,?,?,(SELECT id FROM accounts WHERE family_id=? AND id=? AND archived_at IS NULL),?,?,?)`)
        .bind(loan.id,this.family,loan.name,loan.installment,Number(loan.firstDue.slice(8)),this.family,loan.accountId,Date.now(),loan.firstDue.slice(0,7),loan.id),
      this.db.prepare(`INSERT INTO loans (id,family_id,original,opening_balance,balance,prior_interest,rate,rate_period,first_due)
        VALUES (?,?,?,?,?,?,?,?,?)`).bind(loan.id,this.family,loan.original,loan.openingBalance,loan.openingBalance,loan.priorInterest,loan.rate,loan.ratePeriod,loan.firstDue),
    ]);
  }

  async edit(id: string, body: Record<string, unknown>) {
    const loan = await this.get(id);
    if (loan.archivedAt !== null) throw new LoanError("closed", 409);
    const accountId = identifier(body.accountId);
    const installment = money(body.installment);
    await this.activeAccount(accountId, loan.currency);
    const { cycle } = await this.currentCycle();
    const [saved] = (await this.db.batch([
      ...(loan.categoryId ? [] : this.provisionBudget(id, loan.name, installment, cycle, true)),
      this.db.prepare(`UPDATE budgets SET amount_limit=? WHERE family_id=? AND category_id=? AND period=?
        AND ?<>(SELECT amount_limit FROM commitments WHERE family_id=? AND id=? AND archived_at IS NULL)`)
        .bind(installment, this.family, loan.categoryId ?? id, cycle.start, installment, this.family, id),
      this.db.prepare(`UPDATE commitments SET amount_limit=?,category_id=?,
        account_id=(SELECT id FROM accounts WHERE family_id=? AND id=? AND archived_at IS NULL)
        WHERE family_id=? AND id=? AND archived_at IS NULL`)
        .bind(installment, loan.categoryId ?? id, this.family, accountId, this.family, id),
    ])).slice(-1);
    if (!saved?.meta.changes) throw new LoanError("closed", 409);
  }

  async increaseBudget(id: string, body: Record<string, unknown>) {
    const loan = await this.get(id);
    if (loan.archivedAt !== null) throw new LoanError("closed", 409);
    if (!loan.categoryId) throw new LoanError("budgetUnavailable", 409);
    const amount = money(body.amountLimit);
    const { cycle } = await this.currentCycle();
    const result = await this.db.prepare(`UPDATE budgets SET amount_limit=?
      WHERE family_id=? AND category_id=? AND period=? AND amount_limit<?
      AND EXISTS (SELECT 1 FROM commitments WHERE family_id=? AND id=? AND archived_at IS NULL)`)
      .bind(amount, this.family, loan.categoryId, cycle.start, amount, this.family, id).run();
    if (!result.meta.changes) throw new LoanError("budgetIncreaseRequired", 409);
  }

  async close(id: string) {
    const loan = await this.get(id);
    if (loan.archivedAt !== null) return;
    const { cycle } = await this.currentCycle();
    const [result] = await this.db.batch([
      this.db.prepare(`UPDATE commitments SET archived_at=? WHERE family_id=? AND id=? AND archived_at IS NULL
        AND EXISTS (SELECT 1 FROM loans WHERE family_id=? AND id=? AND balance=0)`)
        .bind(Date.now(), this.family, id, this.family, id),
      this.db.prepare(`UPDATE categories SET available_through=? WHERE family_id=? AND loan_id=?
        AND changes()=1`).bind(cycle.end, this.family, id),
    ]);
    if (!result?.meta.changes) throw new LoanError("invalidBalance", 409);
  }

  private refreshSchedule(id: string) {
    return this.db.prepare(`UPDATE commitments SET loan_next_period=(
      SELECT MIN(candidate) FROM (
        SELECT substr(first_due,1,7) AS candidate FROM loans WHERE family_id=? AND id=?
        UNION SELECT strftime('%Y-%m', period || '-01','+1 month') FROM commitment_payments WHERE family_id=? AND commitment_id=?
      ) WHERE candidate NOT IN (SELECT period FROM commitment_payments WHERE family_id=? AND commitment_id=?)
    ) WHERE family_id=? AND id=?`).bind(this.family,id,this.family,id,this.family,id,this.family,id);
  }

  private async paymentCycle(categoryId: string, occurredAt: string) {
    const { cycle, endDay } = await this.currentCycle();
    const stored = await this.db.prepare(`SELECT period AS start, period_end AS end FROM budgets
      WHERE family_id=? AND category_id=? AND ? BETWEEN period AND period_end`)
      .bind(this.family, categoryId, occurredAt).first<CycleRange>();
    if (stored) return { ...stored, projected: false };
    if (occurredAt <= cycle.end) throw new LoanError("budgetUnavailable", 409);
    let projected = nextCycleAfter(endDay, cycle.end);
    while (projected.end < occurredAt) projected = nextCycleAfter(endDay, projected.end);
    return { ...projected, projected: true };
  }

  async pay(id: string, userId: string, body: Record<string, unknown>) {
    const loan = await this.get(id);
    if (loan.archivedAt !== null) throw new LoanError("closed",409);
    if ((body.expectedBalance !== undefined && body.expectedBalance !== loan.balance) ||
        (body.expectedInstallment !== undefined && body.expectedInstallment !== loan.installment)) {
      throw new LoanError("stale",409);
    }
    const paymentId = identifier(body.id);
    const occurredAt = date(body.occurredAt);
    const accountId = identifier(body.accountId);
    const { principal, interest, period } = splitPayment(loan.balance, loan.installment, body);
    if (period && period !== loan.nextPeriod) throw new LoanError("stale",409);
    await this.activeAccount(accountId, loan.currency);
    const amount = principal + interest;
    const now = Date.now();
    const categoryId = period ? loan.categoryId : null;
    const cycle = categoryId ? await this.paymentCycle(categoryId, occurredAt) : null;
    const cycleBindings = [cycle?.start ?? null, Number(cycle?.projected ?? false), cycle?.start ?? null, cycle?.end ?? null];
    const budgetCheck = cycle ? this.db.prepare(`SELECT ${remainingBudgetSql} AS remaining
      FROM commitments c WHERE c.family_id=? AND c.id=?`)
      .bind(...cycleBindings, this.family, id) : null;
    const assertBudget = async () => {
      if (budgetCheck && Number(await budgetCheck.first<number>("remaining")) < amount) {
        throw new LoanError("budgetExceeded", 409);
      }
    };
    await assertBudget();
    const batch = [
      this.db.prepare(`INSERT INTO transactions (id,family_id,loan_id,account_id,created_by_user_id,amount,description,occurred_at,created_at,updated_at,category_id)
        VALUES (?,?,?,(SELECT a.id FROM accounts a JOIN commitments c ON c.family_id=a.family_id
          JOIN loans l ON l.id=c.id AND l.family_id=c.family_id WHERE a.family_id=? AND a.id=? AND a.archived_at IS NULL AND c.id=?
          AND c.archived_at IS NULL AND l.balance=? AND c.amount_limit=? AND (? IS NULL OR c.loan_next_period=?)
          AND (? IS NULL OR (${remainingBudgetSql})>=?)),?,?,?,?,?,?,?)`)
        .bind(paymentId,this.family,id,this.family,accountId,id,loan.balance,loan.installment,period,period,
          categoryId,...cycleBindings,amount,
          userId,-amount,loan.name,occurredAt,now,now,categoryId),
      this.db.prepare("UPDATE accounts SET balance=balance-? WHERE family_id=? AND id=?").bind(amount,this.family,accountId),
      this.db.prepare("UPDATE loans SET balance=balance-? WHERE family_id=? AND id=?").bind(principal,this.family,id),
      this.db.prepare("INSERT INTO loan_payments (id,family_id,loan_id,period,principal,interest) VALUES (?,?,?,?,?,?)")
        .bind(paymentId,this.family,id,period,principal,interest),
    ];
    if (period) batch.push(
      this.db.prepare("INSERT INTO commitment_payments (id,family_id,commitment_id,period,transaction_id,paid_at) VALUES (?,?,?,?,?,?)")
        .bind(paymentId,this.family,id,period,paymentId,now), this.refreshSchedule(id),
    );
    try {
      await this.db.batch(batch);
    } catch (error) {
      if (error instanceof Error && /constraint/i.test(error.message)) await assertBudget();
      throw error;
    }
  }

  async undo(id: string, paymentId: string) {
    await this.get(id);
    const payment = await this.db.prepare(`SELECT p.principal,p.interest,p.period,t.account_id AS accountId FROM loan_payments p
      JOIN transactions t ON t.id=p.id AND t.family_id=p.family_id WHERE p.family_id=? AND p.loan_id=? AND p.id=? AND t.deleted_at IS NULL`)
      .bind(this.family,id,paymentId).first<Payment>();
    if (!payment) throw new LoanError("notFound",404);
    const active = " AND EXISTS (SELECT 1 FROM transactions WHERE family_id=? AND id=? AND deleted_at IS NULL)";
    const statements = [
      this.db.prepare("UPDATE accounts SET balance=balance+? WHERE family_id=? AND id=?" + active)
        .bind(payment.principal+payment.interest,this.family,payment.accountId,this.family,paymentId),
      this.db.prepare("UPDATE loans SET balance=balance+? WHERE family_id=? AND id=?" + active)
        .bind(payment.principal,this.family,id,this.family,paymentId),
      this.db.prepare("UPDATE commitments SET archived_at=NULL WHERE family_id=? AND id=?" + active)
        .bind(this.family,id,this.family,paymentId),
      this.db.prepare("UPDATE categories SET available_through=NULL WHERE family_id=? AND loan_id=?" + active)
        .bind(this.family,id,this.family,paymentId),
      this.db.prepare("UPDATE transactions SET deleted_at=?,updated_at=? WHERE family_id=? AND id=? AND deleted_at IS NULL")
        .bind(Date.now(),Date.now(),this.family,paymentId),
    ];
    if (payment.period) statements.push(
      this.db.prepare("DELETE FROM commitment_payments WHERE family_id=? AND commitment_id=? AND transaction_id=?").bind(this.family,id,paymentId),
      this.refreshSchedule(id),
    );
    await this.db.batch(statements);
  }
}
