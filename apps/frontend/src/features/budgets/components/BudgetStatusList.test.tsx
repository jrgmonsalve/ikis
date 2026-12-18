import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeAll, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import type { BudgetStatus } from "@/features/budgets/api";
import { formatMoney } from "@/lib/format";
import { BudgetStatusList } from "./BudgetStatusList";

beforeAll(() => i18n.changeLanguage("es"));

function budget(id: string, categoryId: string, amountLimit: number, spent: number): BudgetStatus {
  return { id, categoryId, period: "2026-07", periodEnd: "2026-07-31", amountLimit, spent, isPaused: false };
}

function renderList(props: React.ComponentProps<typeof BudgetStatusList>) {
  return render(
    <MemoryRouter>
      <BudgetStatusList {...props} />
    </MemoryRouter>,
  );
}

describe("BudgetStatusList", () => {
  it("shows a loading state while budget status is being fetched", () => {
    renderList({ budgetStatus: undefined, isLoading: true, categoryName: (id) => id });
    expect(screen.getByText("Cargando…")).toBeInTheDocument();
  });

  it("shows an empty state once loaded with no budgets", () => {
    renderList({ budgetStatus: [], isLoading: false, categoryName: (id) => id });
    expect(screen.getByText("Todavía no hay presupuestos para este mes.")).toBeInTheDocument();
  });

  it("orders budgets by execution and resolves category names through the given lookup", () => {
    const categoryName = vi.fn((id: string) => `Category ${id}`);
    renderList({
      budgetStatus: [budget("half", "c1", 100, 50), budget("quarter", "c2", 100, 25)],
      isLoading: false,
      categoryName,
    });

    const items = screen.getAllByText(/^Category /).map((el) => el.textContent);
    expect(items).toEqual(["Category c2", "Category c1"]);
    expect(categoryName).toHaveBeenCalledWith("c1");
    expect(categoryName).toHaveBeenCalledWith("c2");
  });

  it("caps the displayed percentage at 100 when spending exceeds the limit", () => {
    renderList({ budgetStatus: [budget("over", "c1", 100, 250)], isLoading: false, categoryName: (id) => id });
    expect(screen.getByText("100%")).toBeInTheDocument();
  });

  it("hides paused budgets and offers limit editing for active budgets", () => {
    renderList({
      budgetStatus: [budget("food", "Alimentación", 100, 30), { ...budget("travel", "Viajes", 400, 100), isPaused: true }],
      isLoading: false,
      categoryName: (id) => id,
    });

    expect(screen.getByRole("button", { name: "Límite de Alimentación" })).toBeInTheDocument();
    expect(screen.queryByText("Viajes")).not.toBeInTheDocument();
  });

  it("shows the remaining amount available to spend, not the amount already spent", () => {
    const { container } = renderList({ budgetStatus: [budget("b1", "c1", 1000, 800)], isLoading: false, categoryName: (id) => id });
    expect(container.querySelector(".font-medium.tabular-nums")?.textContent).toBe(
      `${formatMoney(200, "COP")} / ${formatMoney(1000, "COP")}`,
    );
  });

  it("shows a negative remaining amount once spending exceeds the limit", () => {
    const { container } = renderList({ budgetStatus: [budget("over", "c1", 100, 250)], isLoading: false, categoryName: (id) => id });
    expect(container.querySelector(".font-medium.tabular-nums")?.textContent).toBe(
      `${formatMoney(-150, "COP")} / ${formatMoney(100, "COP")}`,
    );
  });
});
