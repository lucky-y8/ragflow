import CopyToClipboard from "@/components/copy-to-clipboard";
import { Button } from "@/components/ui/button";
import { LanguageAbbreviation } from "@/constants/common";
import i18n from "@/locales/config";
import { useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import JsonView from "react18-json-view";
import "react18-json-view/src/style.css";
import "./search-result-view.css";

const Chinese = {
  view: "展示方式",
  results: "查询结果",
  json: "JSON 数据",
  copy: "复制 JSON",
  expandAll: "全部展开",
  collapseAll: "全部折叠",
  hint: "点击省略号展开对象或数组，点击箭头折叠。复制保留完整 JSON。分页结果仅包含当前页；关联 Excel 保留本次返回的全部 Sheet 数据。",
};
const English = {
  view: "Result view",
  results: "Results",
  json: "JSON data",
  copy: "Copy JSON",
  expandAll: "Expand all",
  collapseAll: "Collapse all",
  hint: "Click an ellipsis to expand an object or array, or its arrow to collapse it. Copy keeps the complete JSON. Paginated results include this page; related Excel files retain every returned sheet.",
};
i18n.addResourceBundle(LanguageAbbreviation.Zh, "searchResultView", Chinese, true, true);
i18n.addResourceBundle(LanguageAbbreviation.En, "searchResultView", English, true, true);

function JsonResult({ data }: { data: unknown }) {
  const { t } = useTranslation("searchResultView");
  const formatted = useMemo(() => JSON.stringify(data, null, 2), [data]);
  const [tree, setTree] = useState({ collapsed: 1 as boolean | number, revision: 0 });
  function expandAll() {
    setTree((current) => ({ collapsed: false, revision: current.revision + 1 }));
  }
  function collapseAll() {
    setTree((current) => ({ collapsed: true, revision: current.revision + 1 }));
  }
  return (
    <section className="min-w-0 max-w-full rounded-lg border border-border-button bg-bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-border-button px-4 py-2">
        <p className="min-w-0 basis-full break-words text-xs text-text-secondary">{t("hint")}</p>
        <Button type="button" variant="ghost" size="sm" onClick={expandAll}>
          {t("expandAll")}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={collapseAll}>
          {t("collapseAll")}
        </Button>
        <CopyToClipboard text={formatted} aria-label={t("copy")} className="shrink-0" />
      </div>
      <div
        tabIndex={0}
        role="region"
        aria-label={t("json")}
        className="max-h-[65vh] w-full min-w-0 overflow-auto break-words p-4 font-mono text-xs leading-6 text-text-primary"
      >
        <JsonView
          key={tree.revision}
          src={data}
          collapsed={tree.collapsed}
          collapseObjectsAfterLength={Number.MAX_SAFE_INTEGER}
          collapseStringsAfterLength={Number.MAX_SAFE_INTEGER}
          ignoreLargeArray={tree.collapsed === false}
          displaySize
          enableClipboard={false}
          editable={false}
          matchesURL={false}
          className="search-result-json"
        />
      </div>
    </section>
  );
}

export function SearchResultView({ data, children }: { data: unknown; children: ReactNode }) {
  const { t } = useTranslation("searchResultView");
  const [jsonVisible, setJsonVisible] = useState(false);
  function showResults() {
    setJsonVisible(false);
  }
  function showJson() {
    setJsonVisible(true);
  }
  return (
    <div className="min-w-0 max-w-full space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label={t("view")}>
        <Button
          type="button"
          variant={jsonVisible ? "ghost" : "secondary"}
          aria-pressed={!jsonVisible}
          onClick={showResults}
        >
          {t("results")}
        </Button>
        <Button
          type="button"
          variant={jsonVisible ? "secondary" : "ghost"}
          aria-pressed={jsonVisible}
          onClick={showJson}
        >
          {t("json")}
        </Button>
      </div>
      {jsonVisible ? <JsonResult data={data} /> : children}
    </div>
  );
}
