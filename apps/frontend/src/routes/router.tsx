import { LoanPage, NewLoanPage } from "./LoanPage";
import { createBrowserRouter } from "react-router";
import { AccountsPage } from "./AccountsPage";
import { BudgetsPage } from "./BudgetsPage";
import { CategoriesPage } from "./CategoriesPage";
import { CommitmentsPage } from "./CommitmentsPage";
import { Dashboard } from "./Dashboard";
import { RequireAuth, RequireFamily, RequireNoFamily } from "./guards";
import { Login } from "./Login";
import { OnboardingFamily } from "./OnboardingFamily";
import { RootLayout } from "./RootLayout";
import { SettingsPage } from "./SettingsPage";
import { TransactionsPage } from "./TransactionsPage";

export const router = createBrowserRouter([
  { path: "/login", element: <Login /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <RequireNoFamily />,
        children: [{ path: "/onboarding/family", element: <OnboardingFamily /> }],
      },
      {
        element: <RequireFamily />,
        children: [
          {
            element: <RootLayout />,
            children: [
              { path: "/", element: <Dashboard /> },
              { path: "/categories", element: <CategoriesPage /> },
              { path: "/accounts", element: <AccountsPage /> },
              { path: "/transactions", element: <TransactionsPage /> },
              { path: "/budgets", element: <BudgetsPage /> },
              { path: "/commitments", element: <CommitmentsPage /> },
              { path: "/loans/new", element: <NewLoanPage /> },
              { path: "/loans/:id", element: <LoanPage /> },
              { path: "/loans/:id/pay", element: <LoanPage pay /> },
              { path: "/settings", element: <SettingsPage /> },
            ],
          },
        ],
      },
    ],
  },
]);
