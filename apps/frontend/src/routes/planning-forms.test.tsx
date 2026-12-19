import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { BudgetStatusList } from "@/features/budgets/components/BudgetStatusList";
import { useBudgetStatus } from "@/features/budgets/hooks";
import { todayDate } from "@/lib/format";
import { BudgetsPage } from "./BudgetsPage";
import { CommitmentsPage } from "./CommitmentsPage";

beforeAll(() => i18n.changeLanguage("es"));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it.each(["budgets", "commitments"])("keeps the %s draft when a new category is selected", async (page) => {
  const categories: { id: string; name: string; children: never[] }[] = [];
  const writes: { path: string; body: unknown }[] = [];
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    const path = new URL(url).pathname.replace("/api/v1/", "");
    if (options.method === "POST") {
      const body = JSON.parse(String(options.body));
      writes.push({ path, body });
      if (path === "categories") {
        const category = { id: "pets", name: body.name, children: [] };
        categories.push(category);
        return Response.json(category);
      }
      return Response.json({ id: "created" });
    }
    if (path === "categories") return Response.json(categories);
    if (path === "accounts") return Response.json([{ id: "wallet", name: "Efectivo", archivedAt: null }]);
    if (path === "budgets/cycle") return Response.json({ start: "2026-12-01", end: "2026-12-31" });
    return Response.json([]);
  });

  const user = userEvent.setup();
  const isBudget = page === "budgets";
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter>
    {isBudget ? <BudgetsPage /> : <CommitmentsPage />}
  </MemoryRouter></QueryClientProvider>);

  await user.click(screen.getByRole("button", { name: isBudget ? "Agregar presupuesto" : "Agregar compromiso" }));
  const form = within(await screen.findByRole("dialog"));
  expect(form.getByRole("button", { name: "Guardar" })).toBeDisabled();
  if (!isBudget) {
    await user.type(form.getByLabelText("Nombre"), "Veterinario");
    await user.type(form.getByLabelText("Día de vencimiento de cada mes"), "18");
    expect(form.getByRole("combobox", { name: "Cuenta" })).toHaveTextContent("Efectivo");
  }
  const amount = form.getByLabelText(isBudget ? "Límite" : "Monto");
  await user.type(amount, "35000");

  await user.click(form.getByRole("combobox", { name: /Categoría/ }));
  await user.click(await screen.findByRole("option", { name: "Crear categoría" }));
  const nested = within(await screen.findByRole("dialog", { name: "Crear categoría" }));
  await user.type(nested.getByLabelText("Nombre"), "Mascotas");
  await user.click(nested.getByRole("button", { name: "Crear categoría" }));

  await waitFor(() => expect(form.getByRole("combobox", { name: /Categoría/ })).toHaveTextContent("Mascotas"));
  expect(amount).toHaveValue("35.000");
  expect(writes).toEqual([{ path: "categories", body: { name: "Mascotas", parentId: null } }]);
  await user.click(form.getByRole("button", { name: "Guardar" }));
  await waitFor(() => expect(writes[1]).toEqual({
    path: page,
    body: isBudget ? { categoryId: "pets", amountLimit: 35000 }
      : { name: "Veterinario", categoryId: "pets", amountLimit: 35000, dueDay: 18, accountId: "wallet" },
  }));
});

it("opens a recurring payment's edit form from its visible edit button", async () => {
  const commitment = {
    id: "internet", name: "Internet", amountLimit: 90000, dueDay: 18, accountId: "wallet",
    categoryId: null, currentPeriod: "2026-12", paidThisPeriod: false, archivedAt: null,
  };
  vi.stubGlobal("fetch", async (url: string) => {
    const path = new URL(url).pathname;
    if (path === "/api/v1/commitments") return Response.json([commitment]);
    if (path === "/api/v1/accounts") return Response.json([{ id: "wallet", name: "Efectivo", archivedAt: null }]);
    return Response.json([]);
  });

  const user = userEvent.setup();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter><CommitmentsPage /></MemoryRouter></QueryClientProvider>);

  const edit = await screen.findByRole("button", { name: "Editar Internet" });
  expect(edit).toHaveTextContent("Editar");
  await user.click(edit);
  const form = within(await screen.findByRole("dialog", { name: "Internet" }));
  expect(form.getByLabelText("Monto")).toHaveValue("90.000");
  expect(form.getByRole("button", { name: "Desactivar" })).toBeEnabled();
});

it("edits and pauses a budget from the dashboard list, then reactivates it in Budgets", async () => {
  let budget = { id: "travel", categoryId: "travel-category", amountLimit: 500000, spent: 50000, isPaused: false };
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    const path = new URL(url).pathname;
    if (path === "/api/v1/budgets/travel" && options.method === "PATCH") {
      budget = { ...budget, ...JSON.parse(String(options.body)) };
      return Response.json(budget);
    }
    if (path === "/api/v1/categories") return Response.json([{ id: "travel-category", name: "Viajes", children: [] }]);
    if (path === "/api/v1/budgets/cycle") return Response.json({ start: "2026-12-01", end: "2026-12-31" });
    return Response.json([budget]);
  });

  function DashboardList() {
    const { data, isLoading } = useBudgetStatus(todayDate());
    return <BudgetStatusList budgetStatus={data} isLoading={isLoading} categoryName={() => "Viajes"} />;
  }

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const user = userEvent.setup();
  const { unmount } = render(<QueryClientProvider client={client}><MemoryRouter><DashboardList /></MemoryRouter></QueryClientProvider>);
  await user.click(await screen.findByRole("button", { name: "Límite de Viajes" }));
  const edit = within(await screen.findByRole("dialog", { name: "Límite de Viajes" }));
  const limit = edit.getByLabelText("Límite");
  await user.clear(limit);
  await user.type(limit, "450000");
  await user.click(edit.getByRole("button", { name: "Guardar" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(budget.amountLimit).toBe(450000);

  await user.click(screen.getByRole("button", { name: "Límite de Viajes" }));
  await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Pausar" }));
  await waitFor(() => expect(screen.queryByText("Viajes")).not.toBeInTheDocument());
  expect(budget.isPaused).toBe(true);
  unmount();

  render(<QueryClientProvider client={client}><MemoryRouter><BudgetsPage /></MemoryRouter></QueryClientProvider>);
  const paused = within(await screen.findByRole("region", { name: "Pausados" }));
  await user.click(paused.getByRole("button", { name: "Reactivar" }));
  const reactivate = within(await screen.findByRole("dialog", { name: "Reactivar Viajes" }));
  expect(reactivate.getByLabelText("Límite")).toHaveValue("450.000");
  await user.click(reactivate.getByRole("button", { name: "Reactivar" }));
  expect(await screen.findByRole("button", { name: "Editar límite" })).toBeInTheDocument();
  expect(budget.isPaused).toBe(false);
});
