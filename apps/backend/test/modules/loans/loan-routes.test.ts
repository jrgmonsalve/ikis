import { env } from "cloudflare:test";
import { expect, it } from "vitest";
import { createApp } from "../../../src/app";
import { DrizzleAccountRepository } from "../../../src/modules/accounts/infrastructure/persistence/drizzle-account-repository";
import { DrizzleFamilyRepository } from "../../../src/modules/families/infrastructure/persistence/drizzle-family-repository";
import { DrizzleUserRepository } from "../../../src/modules/users/infrastructure/persistence/drizzle-user-repository";
import { createDb } from "../../../src/shared/db";
import { signAppJwt } from "../../../src/shared/jwt";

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
  return { request, accountId: account.id };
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
