export type Category = {
  id: string;
  familyId: string;
  parentId: string | null;
  name: string;
  loanId?: string | null;
  availableThrough?: string | null;
  createdAt: Date;
};

export const assertCanBeParent = (parent: Category): void => {
  if (parent.loanId) throw new Error("Manage this category from its loan");
  if (parent.parentId !== null) {
    throw new Error("A subcategory cannot have children");
  }
};
