import type { ReactElement } from "react";
import type { Row, Table } from "@tanstack/react-table";
import { useTranslation } from "react-i18next";
import { Checkbox } from "@/components/ui/checkbox";
import "./translations";

export function UserSelectionHeader({
  table,
}: {
  table: Table<AdminService.ListUsersItem>;
}): ReactElement {
  const { t } = useTranslation("adminBatch");
  const handleChange = (checked: boolean | "indeterminate"): void =>
    table.toggleAllPageRowsSelected(checked === true);
  return (
    <Checkbox
      aria-label={t("selectPage")}
      checked={
        table.getIsAllPageRowsSelected() ||
        (table.getIsSomePageRowsSelected() ? "indeterminate" : false)
      }
      onCheckedChange={handleChange}
    />
  );
}
export function UserSelectionCell({ row }: { row: Row<AdminService.ListUsersItem> }): ReactElement {
  const { t } = useTranslation("adminBatch");
  const handleChange = (checked: boolean | "indeterminate"): void =>
    row.toggleSelected(checked === true);
  return (
    <Checkbox
      aria-label={t("selectRow", { name: row.original.email })}
      checked={row.getIsSelected()}
      disabled={!row.getCanSelect()}
      onCheckedChange={handleChange}
    />
  );
}
export function DatasetSelection({
  id,
  name,
  selected,
  onChange,
}: {
  id: string;
  name: string;
  selected: boolean;
  onChange: (id: string, selected: boolean) => void;
}): ReactElement {
  const { t } = useTranslation("adminBatch");
  const handleChange = (checked: boolean | "indeterminate"): void => onChange(id, checked === true);
  return (
    <Checkbox
      aria-label={t("selectRow", { name })}
      checked={selected}
      onCheckedChange={handleChange}
    />
  );
}
