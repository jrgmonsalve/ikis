import { Hono } from "hono";
import { authMiddleware, type AuthVariables } from "../../../../shared/auth-middleware";
import type { Bindings } from "../../../../shared/env";
import { LoanError } from "../../domain/loan";
import { LoanRepository } from "../persistence/loan-repository";

export const loanRoutes = new Hono<{ Bindings: Bindings; Variables: AuthVariables & { loans: LoanRepository } }>();
loanRoutes.use("*", authMiddleware);
loanRoutes.use("*", async (c,next) => {
  const family = c.get("familyId");
  if (!family) return c.json({ error: "Family required" },400);
  c.set("loans",new LoanRepository(c.env.DB,family));
  await next();
});
loanRoutes.onError((err,c) => {
  if (err instanceof LoanError) return c.json({ error: err.message },err.status);
  if (/constraint/i.test(err.message)) return c.json({ error: "stale" },409);
  throw err;
});
loanRoutes.get("/",async c => c.json(await c.get("loans").list()));
loanRoutes.post("/",async c => {
  const body = await c.req.json();
  await c.get("loans").create(body);
  return c.json({ id: body.id },201);
});
loanRoutes.patch("/:id",async c => {
  await c.get("loans").edit(c.req.param("id"),await c.req.json());
  return c.body(null,204);
});
loanRoutes.patch("/:id/budget", async c => {
  await c.get("loans").increaseBudget(c.req.param("id"), await c.req.json());
  return c.body(null, 204);
});
loanRoutes.post("/:id/close",async c => {
  await c.get("loans").close(c.req.param("id"));
  return c.body(null,204);
});
loanRoutes.post("/:id/payments",async c => {
  await c.get("loans").pay(c.req.param("id"),c.get("userId"),await c.req.json());
  return c.body(null,204);
});
loanRoutes.delete("/:id/payments/:payment",async c => {
  await c.get("loans").undo(c.req.param("id"),c.req.param("payment"));
  return c.body(null,204);
});
