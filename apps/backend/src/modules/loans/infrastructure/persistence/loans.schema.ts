import { sql } from "drizzle-orm";
import { check, index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { commitments } from "../../../commitments/infrastructure/persistence/commitments.schema";
import { transactions } from "../../../transactions/infrastructure/persistence/transactions.schema";

export const loans = sqliteTable("loans", {
  id: text("id").primaryKey().references(() => commitments.id),
  familyId: text("family_id").notNull(),
  original: integer("original").notNull(),
  openingBalance: integer("opening_balance").notNull(),
  balance: integer("balance").notNull(),
  priorInterest: integer("prior_interest"),
  rate: real("rate").notNull(),
  ratePeriod: text("rate_period", { enum: ["monthly", "annual"] }).notNull(),
  firstDue: text("first_due").notNull(),
}, (t) => [
  index("idx_loans_family").on(t.familyId),
  check("valid_loan_balance", sql`${t.balance} BETWEEN 0 AND ${t.openingBalance}`),
]);

export const loanPayments = sqliteTable("loan_payments", {
  id: text("id").primaryKey().references(() => transactions.id),
  familyId: text("family_id").notNull(),
  loanId: text("loan_id").notNull().references(() => loans.id),
  period: text("period"),
  principal: integer("principal").notNull(),
  interest: integer("interest").notNull(),
}, (t) => [index("idx_loan_payments_family_loan").on(t.familyId, t.loanId)]);
