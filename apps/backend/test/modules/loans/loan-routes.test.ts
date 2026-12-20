import { env } from "cloudflare:test";
import { expect, it } from "vitest";
import { createApp } from "../../../src/app";
import { DrizzleAccountRepository } from "../../../src/modules/accounts/infrastructure/persistence/drizzle-account-repository";
import { DrizzleFamilyRepository } from "../../../src/modules/families/infrastructure/persistence/drizzle-family-repository";
import { DrizzleUserRepository } from "../../../src/modules/users/infrastructure/persistence/drizzle-user-repository";
import { createDb } from "../../../src/shared/db";
import { signAppJwt } from "../../../src/shared/jwt";
import { ensureCurrentCycleBudgets, todayIsoDate } from "../../../src/modules/budgets/application/ensure-current-cycle-budgets";
import { cycleContaining, nextCycleAfter } from "../../../src/modules/budgets/domain/budget";
import { DrizzleBudgetRepository } from "../../../src/modules/budgets/infrastructure/persistence/drizzle-budget-repository";

async function household() {
  const db = createDb(env.DB);
  const users = new DrizzleUserRepository(db);
  const user = await users.create({ googleId: crypto.randomUUID(), email: crypto.randomUUID()+"@example.com", name: "Test" });
  const family = await new DrizzleFamilyRepository(db).create({ name: "Household" });
  await users.assignFamily(user.id, family.id);
  const account = await new DrizzleAccountRepository(db).create({ familyId: family.id, type: "checking", name: "Account" });
  const token = await signAppJwt(env.JWT_SECRET, { sub: user.id });
  const app = createApp();
  const request = (path: string, method = "GET", data?: object) => app.request("/api/v1"+path, {
    method, headers: { Authorization: "Bearer "+token, "Content-Type":"application/json" }, body: JSON.stringify(data),
  }, env);
  return { request, accountId: account.id, family };
}

it("keeps installments, extra principal, reversals, account balances and due dates in sync", async () => {
  const { request, accountId } = await household();
  const id = crypto.randomUUID();
  const path = "/loans/"+id;
  const create = { id, accountId, name:"Car", original:1000, openingBalance:700, priorInterest:null, rate:1.5,ratePeriod:"monthly", installment:200,firstDue:"2028-01-31" };
  expect((await request("/loans","POST",create)).status).toBe(201);
  const status = async () => (await (await request("/loans")).json<{ balance:number; nextDue:string; payments: object[]; archivedAt:number|null }[]>())[0];
  expect(await status()).toMatchObject({ balance:700, nextDue:"2028-01-31", payments:[] });
  const installmentId = crypto.randomUUID();
  const pay = { id:installmentId,kind:"installment",period:"2028-01",interest:40,occurredAt:"2028-01-30",accountId };
  expect((await request(path+"/payments","POST",pay)).status).toBe(204);
  expect(await status()).toMatchObject({ balance:540, nextDue:"2028-02-29", payments:[{principal:160,interest:40}] });
  expect((await request(path+"/payments","POST",pay)).status).toBe(409);
  expect((await request("/transactions/"+installmentId,"DELETE")).status).toBe(409);
  expect((await request("/commitments/"+id+"/payments","POST",{ period:"2028-02" })).status).toBe(400);
  const extra = { id:crypto.randomUUID(), kind:"principal", amount:540, accountId, occurredAt:"2028-01-31" };
  expect((await request(path+"/payments","POST",{ ...extra,amount:541 })).status).toBe(400);
  expect((await request(path+"/payments","POST",extra)).status).toBe(204);
  expect(await status()).toMatchObject({ balance:0,nextDue:"2028-02-29" });
  expect((await request(path+"/close","POST")).status).toBe(204);
  expect(await (await request("/commitments/upcoming")).json()).toEqual([]);
  expect((await request(path+"/payments/"+extra.id,"DELETE")).status).toBe(204);
  expect(await status()).toMatchObject({ balance:540,archivedAt:null });
  const other = await household();
  expect((await other.request(path+"/payments/"+installmentId,"DELETE")).status).toBe(404);
  expect((await request(path+"/payments/"+installmentId,"DELETE")).status).toBe(204);
  expect(await status()).toMatchObject({ balance:700,nextDue:"2028-01-31",payments:[] });
  expect(await (await request("/accounts")).json()).toEqual([expect.objectContaining({ id:accountId,balance:0 })]);
  expect(await (await request("/transactions")).json()).toEqual([]);
});

it("integrates a new loan with its budget through payment, rollover, closure and reversal", async () => {
  const { request, accountId, family } = await household();
  const id = crypto.randomUUID();
  const today = todayIsoDate();
  const path = "/loans/" + id;
  const budgetRepository = new DrizzleBudgetRepository(createDb(env.DB));
  const readBudget = async (day: string) => (await budgetRepository.getStatusActiveOn(family.id, day))
    .find((budget) => budget.categoryId === id);

  expect((await request("/loans", "POST", {
    id, accountId, name: "Car", original: 500, openingBalance: 500,
    rate: 0, ratePeriod: "monthly", installment: 150, firstDue: today,
  })).status).toBe(201);
  expect(await (await request("/categories")).json()).toMatchObject([{ id, loanId: id }]);
  expect(await readBudget(today)).toMatchObject({ amountLimit: 150, spent: 0, isPaused: false });
  expect((await request(path, "PATCH", { accountId, installment: 200 })).status).toBe(204);
  expect(await readBudget(today)).toMatchObject({ amountLimit: 200 });
  const firstPeriod = today.slice(0, 7);
  const secondPeriod = nextCycleAfter(31, cycleContaining(31, today).end).start.slice(0, 7);
  const payment = { kind: "installment", accountId, interest: 10, occurredAt: today };
  expect((await request(path + "/payments", "POST", { ...payment, id: crypto.randomUUID(), period: firstPeriod })).status).toBe(204);
  const secondId = crypto.randomUUID();
  const second = { ...payment, id: secondId, period: secondPeriod };
  const blocked = await request(path + "/payments", "POST", second);
  expect(blocked.status).toBe(409);
  expect(await blocked.json()).toMatchObject({ error: "budgetExceeded" });
  expect(await readBudget(today)).toMatchObject({ spent: 200 });
  expect((await request(path + "/budget", "PATCH", { amountLimit: 400 })).status).toBe(204);
  expect((await request(path + "/payments", "POST", second)).status).toBe(204);
  const extraId = crypto.randomUUID();
  expect((await request(path + "/payments", "POST", {
    id: extraId, kind: "principal", amount: 120, accountId, occurredAt: today,
  })).status).toBe(204);
  expect(await readBudget(today)).toMatchObject({ amountLimit: 400, spent: 400 });
  expect((await request(path + "/close", "POST")).status).toBe(204);
  expect(await readBudget(today)).toMatchObject({ isPaused: false, spent: 400 });
  const { cycle } = await ensureCurrentCycleBudgets(budgetRepository, family.id, family, today);
  expect(await (await request("/categories")).json()).toMatchObject([{ id, availableThrough: cycle.end }]);
  const next = nextCycleAfter(family.budgetCycleEndDay, cycle.end);
  await ensureCurrentCycleBudgets(budgetRepository, family.id, family, next.start);
  expect(await readBudget(next.start)).toMatchObject({ amountLimit: 200, isPaused: true });

  expect((await request(path + "/payments/" + secondId, "DELETE")).status).toBe(204);
  expect(await readBudget(today)).toMatchObject({ spent: 200 });
  expect(await readBudget(next.start)).toMatchObject({ isPaused: false });
  expect(await (await request("/categories")).json()).toMatchObject([{ id, availableThrough: null }]);
  expect(await (await request("/accounts")).json()).toMatchObject([{ balance: -320 }]);
});
