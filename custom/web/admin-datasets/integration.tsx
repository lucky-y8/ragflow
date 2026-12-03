import { Database } from "lucide-react";
import type { TFunction } from "i18next";
import "./translations";

export const AdminDatasetsPath = "/admin/datasets";
export const AdminDatasetsRoute = { path: AdminDatasetsPath, Component: () => import("./index") };
export function adminDatasetsNavigation(t: TFunction) {
  return {
    path: AdminDatasetsPath,
    name: t("adminDatasets:title"),
    icon: <Database className="size-[1em]" />,
  };
}
