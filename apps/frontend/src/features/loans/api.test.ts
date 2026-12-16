import { describe, expect, it } from "vitest";
import { loanTotals, type Loan } from "./api";

describe("loan totals", () => {
  const loan = { original:1000, openingBalance:700, balance:500, payments:[{principal:180,interest:20},{principal:20,interest:0}] } as Loan;
  it("includes pre-existing principal and interest when historical interest is known", () => {
    expect(loanTotals({...loan,priorInterest:50})).toEqual({principal:500,interest:70,total:570});
  });
  it("counts only payments recorded since setup in the total when historical interest is unknown", () => {
    expect(loanTotals({...loan,priorInterest:null})).toEqual({principal:500,interest:20,total:220});
  });
});
