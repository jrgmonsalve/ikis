import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { FlatCategory } from "./flatten";
import { useCreateCategory } from "./hooks";

type Props = {
  options: FlatCategory[];
  value: string;
  onChange: (id: string) => void;
  optional?: boolean;
};

export function CategoryPicker({ options, value, onChange, optional = false }: Props) {
  const { t } = useTranslation();
  const create = useCreateCategory();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const placeholder = t(optional ? "commitments.noCategory" : "movements.selectCategory");

  function select(id: string | null) {
    if (id === "create") {
      create.reset();
      setName("");
      setOpen(true);
    } else {
      onChange(id === "none" ? "" : id ?? "");
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="plan-category">{t(optional ? "commitments.optionalCategory" : "budgets.categoryLabel")}</Label>
      <Select value={value || (optional ? "none" : null)} onValueChange={select}>
        <SelectTrigger id="plan-category" className="w-full">
          <SelectValue>{() => options.find((option) => option.id === value)?.label ?? placeholder}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="create">{t("categories.create")}</SelectItem>
          {optional && <SelectItem value="none">{placeholder}</SelectItem>}
          {options.map((option) => <SelectItem key={option.id} value={option.id}>{option.label}</SelectItem>)}
        </SelectContent>
      </Select>
      <Dialog open={open} onOpenChange={(next) => { if (!create.isPending) setOpen(next); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t("categories.create")}</DialogTitle></DialogHeader>
          <form className="flex flex-col gap-4" onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            if (!name.trim() || create.isPending) return;
            create.mutate({ name: name.trim(), parentId: null }, { onSuccess: (category) => {
              onChange(category.id);
              setOpen(false);
            } });
          }}>
            <Label htmlFor="new-category-name">{t("categories.nameLabel")}</Label>
            <Input id="new-category-name" value={name} onChange={(event) => setName(event.target.value)} autoFocus />
            {create.isError && <p role="alert">{t("common.saveError")}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={create.isPending} onClick={() => setOpen(false)}>{t("categories.cancel")}</Button>
              <Button type="submit" disabled={!name.trim() || create.isPending}>{t("categories.create")}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
