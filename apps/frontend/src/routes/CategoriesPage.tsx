import { Menu } from "@base-ui/react/menu";
import { ChevronDown, Ellipsis } from "lucide-react";
import type { FormEvent } from "react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { todayDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Category } from "@/features/categories/api";
import {
  useCategoryTree,
  useCreateCategory,
  useDeleteCategory,
  useRenameCategory,
} from "@/features/categories/hooks";

type DialogState =
  | { mode: "create-root" }
  | { mode: "create-sub"; parent: Category }
  | { mode: "rename"; category: Category };

export function CategoriesPage() {
  const { t } = useTranslation();
  const { data: categories, isLoading } = useCategoryTree();
  const createCategory = useCreateCategory();
  const renameCategory = useRenameCategory();
  const deleteCategory = useDeleteCategory();
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [name, setName] = useState("");

  function openDialog(state: DialogState, initialName = "") {
    createCategory.reset();
    renameCategory.reset();
    setDialog(state);
    setName(initialName);
  }

  function closeDialog() {
    setDialog(null);
    setName("");
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!dialog || !trimmed) {
      return;
    }

    if (dialog.mode === "create-root") {
      createCategory.mutate({ name: trimmed, parentId: null }, { onSuccess: closeDialog });
    } else if (dialog.mode === "create-sub") {
      createCategory.mutate({ name: trimmed, parentId: dialog.parent.id }, { onSuccess: closeDialog });
    } else {
      renameCategory.mutate({ id: dialog.category.id, name: trimmed }, { onSuccess: closeDialog });
    }
  }

  function handleDelete(category: Category) {
    if (window.confirm(t("categories.deleteConfirm", { name: category.name }))) {
      deleteCategory.mutate(category.id);
    }
  }

  function actions(category: Category) {
    return (
      <Menu.Root>
        <Menu.Trigger render={<Button variant="ghost" size="icon" aria-label={t("categories.actions", { name: category.name })} />}>
          <Ellipsis />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner align="end" sideOffset={4} className="z-40">
            <Menu.Popup className="min-w-36 rounded-lg border bg-popover p-1 text-sm shadow-md">
              <Menu.Item className="cursor-pointer rounded px-3 py-2 data-highlighted:bg-accent" onClick={() => openDialog({ mode: "rename", category }, category.name)}>
                {t("categories.rename")}
              </Menu.Item>
              <Menu.Item className="cursor-pointer rounded px-3 py-2 text-destructive data-highlighted:bg-accent" disabled={deleteCategory.isPending} onClick={() => handleDelete(category)}>
                {t("categories.delete")}
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    );
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="font-heading text-2xl font-medium">{t("categories.title")}</h1>
        <Button onClick={() => openDialog({ mode: "create-root" })}>{t("categories.addRoot")}</Button>
      </div>

      {isLoading && <p className="text-muted-foreground">{t("common.loading")}</p>}
      {!isLoading && categories?.length === 0 && (
        <p className="text-muted-foreground">{t("categories.empty")}</p>
      )}

      <ul className="flex flex-col gap-2">
        {categories?.map((category) => category.loanId ? (
          <li key={category.id} className="flex min-h-14 items-center justify-between gap-2 rounded-xl border border-border bg-card px-3">
            <div className="min-w-0 break-words">
              <span className="font-medium">{category.name}</span>
              {category.availableThrough && category.availableThrough < todayDate() && (
                <p className="text-sm text-muted-foreground">{t("categories.archived")}</p>
              )}
            </div>
            <Link className="text-sm text-primary underline" to={`/loans/${category.loanId}`}>{t("loans.viewLoan")}</Link>
          </li>
        ) : (
          <li key={category.id} className="relative rounded-xl border border-border bg-card px-3">
            <details className="group">
              <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 pr-11">
                <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
                <span className="min-w-0 break-words font-medium">{category.name}</span>
                <span className="ml-auto text-xs text-muted-foreground">{t("categories.subCount", { count: category.children.length })}</span>
              </summary>
              <ul className="border-t py-1 pl-5">
                {category.children.map((child) => (
                  <li key={child.id} className="flex items-center justify-between gap-2">
                    <span>{child.name}</span>{actions(child)}
                  </li>
                ))}
              </ul>
              <Button variant="ghost" size="sm" className="mb-2 text-primary" onClick={() => openDialog({ mode: "create-sub", parent: category })}>
                {t("categories.addSubcategory")}
              </Button>
            </details>
            <div className="absolute right-1 top-1.5">{actions(category)}</div>
          </li>
        ))}
      </ul>

      {deleteCategory.isError && <p role="alert">{t("categories.deleteError")}</p>}
      <Dialog open={dialog !== null} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialog?.mode === "rename" ? t("categories.rename") : dialog?.mode === "create-sub" ? t("categories.subFor", { name: dialog.parent.name }) : t("categories.addRoot")}</DialogTitle>
          </DialogHeader>
          <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
            <div className="flex flex-col gap-2">
              <Label htmlFor="category-name">{t("categories.nameLabel")}</Label>
              <Input
                id="category-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoFocus
              />
            </div>
            {(renameCategory.isError || createCategory.isError) && <p role="alert">{t("common.saveError")}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={closeDialog}>
                {t("categories.cancel")}
              </Button>
              <Button type="submit" disabled={!name.trim() || createCategory.isPending || renameCategory.isPending}>
                {t("categories.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
