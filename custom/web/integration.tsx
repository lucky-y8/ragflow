import type { TFunction } from "i18next";
import { LucideListFilter, LucideTextSearch } from "lucide-react";
import "./keyword-search/translations";
import "./structured-search/translations";

const SearchPaths = {
  keyword: "/keyword-search",
  structured: "/structured-search",
};

export function customDatasetRoutes(base: string) {
  return [
    {
      path: `${base}${SearchPaths.keyword}/:id`,
      Component: () => import("./keyword-search"),
    },
    {
      path: `${base}${SearchPaths.structured}/:id`,
      Component: () => import("./structured-search"),
    },
  ];
}

export function customDatasetItems(t: TFunction) {
  return [
    {
      icon: <LucideTextSearch className="size-[1em]" />,
      label: t("title", { ns: "keywordSearch" }),
      key: SearchPaths.keyword,
    },
    {
      icon: <LucideListFilter className="size-[1em]" />,
      label: t("title", { ns: "structuredSearch" }),
      key: SearchPaths.structured,
    },
  ];
}
