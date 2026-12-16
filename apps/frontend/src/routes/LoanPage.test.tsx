import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { LoanPage } from "./LoanPage";

beforeAll(() => i18n.changeLanguage("es"));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it.each(["installment", "principal"])("submits the %s as one distinct payment", async kind => {
  const loan = {
    id: "loan", name: "Vehículo", currency: "COP", original: 1000, openingBalance: 800,
    balance: 800, priorInterest: null, installment: 200, nextDue: "2028-01-31", nextPeriod: "2028-01",
    accountId: "bank", rate: 1, ratePeriod: "monthly", archivedAt: null, payments: [],
  };
  const writes: Record<string, unknown>[] = [];
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    if (options.method === "POST") {
      writes.push(JSON.parse(String(options.body)));
      return new Response(null, { status: 204 });
    }
    if (url.endsWith("/accounts")) return Response.json([{ id: "bank", name: "Banco", currency: "COP", archivedAt: null }]);
    return Response.json([loan]);
  });
  const isInstallment = kind === "installment";
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={[isInstallment ? "/loans/loan/pay" : "/loans/loan"]}>
      <Routes>
        <Route path="/loans/:id/pay" element={<LoanPage pay />} />
        <Route path="/loans/:id" element={<LoanPage />} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>);
  if (!isInstallment) await user.click(await screen.findByRole("button", { name: "Abonar a capital" }));
  const field = await screen.findByLabelText(isInstallment ? "Intereses de esta cuota según el extracto" : "Monto del abono a capital");
  expect(screen.getByRole("button", { name: "Guardar" })).toBeDisabled();
  await user.type(field, "50");
  expect(screen.getByText(/Saldo después del pago/)).toHaveTextContent(isInstallment ? "650" : "750");
  await user.click(screen.getByRole("button", { name: "Guardar" }));
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(writes[0]).toMatchObject(isInstallment
    ? { kind, interest: 50, period: "2028-01", accountId: "bank" }
    : { kind, amount: 50, accountId: "bank" });
  expect(writes[0]).not.toHaveProperty(isInstallment ? "amount" : "interest");
});
