import { useState, type ChangeEvent, type FormEvent, type ReactElement } from "react";
import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Database, Plus } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { BatchActions } from "../admin-batch";
import { DatasetSelection } from "../admin-batch/selection";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import message from "@/components/ui/message";
import {
  DatasetService,
  type Dataset,
  type DatasetDetail,
  type DatasetInput,
  type Filters,
  type Workspace,
  type FilterOption,
} from "./service";
import { FilterSelect } from "./filter-select";
import "./translations";

const DatasetKeys = {
  all: () => ["admin", "datasets"] as const,
  list: (filters: Filters) => [...DatasetKeys.all(), "list", filters] as const,
  detail: (id: string) => [...DatasetKeys.all(), "detail", id] as const,
  workspaces: (keywords: string, page: number) =>
    [...DatasetKeys.all(), "workspaces", keywords, page] as const,
};
const InitialFilters: Filters = {
  dataset_id: "",
  user_id: "",
  tenant_id: "",
  page: 1,
  page_size: 20,
};
interface FilterSelection {
  dataset: FilterOption | null;
  user: FilterOption | null;
  workspace: FilterOption | null;
}
const EmptySelection: FilterSelection = { dataset: null, user: null, workspace: null };
type Mode = { kind: "create" } | { kind: "view" | "edit"; dataset: Dataset };

function WorkspacePicker({
  value,
  onChange,
}: {
  value: Workspace | null;
  onChange: (workspace: Workspace) => void;
}): ReactElement {
  const { t } = useTranslation("adminDatasets");
  const [draft, setDraft] = useState("");
  const [keywords, setKeywords] = useState("");
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: DatasetKeys.workspaces(keywords, page),
    queryFn: () => DatasetService.workspaces(keywords, page),
    retry: false,
  });
  const handleDraft = (event: ChangeEvent<HTMLInputElement>): void => setDraft(event.target.value);
  const handleSearch = (): void => {
    setKeywords(draft.trim());
    setPage(1);
  };
  const handlePrevious = (): void => setPage((current) => Math.max(1, current - 1));
  const handleNext = (): void => setPage((current) => current + 1);
  const handleSelect = (id: string): void => {
    const workspace = query.data?.workspaces.find((entry) => entry.id === id);
    if (workspace) onChange(workspace);
  };
  const handleRetry = (): void => {
    void query.refetch();
  };
  return (
    <div className="min-w-0 space-y-3">
      <Label htmlFor="workspace-search">{t("workspaceSearch")}</Label>
      <div className="flex min-w-0 gap-2">
        <Input id="workspace-search" value={draft} onChange={handleDraft} />
        <Button type="button" variant="outline" onClick={handleSearch}>
          {t("search")}
        </Button>
      </div>
      {value && (
        <p className="break-all text-sm">
          {t("workspace")}: {value.name} · {value.owner_email}
        </p>
      )}
      {query.isLoading && <p role="status">{t("loading")}</p>}
      {query.isError && (
        <div role="alert">
          {t("error")}{" "}
          <Button variant="outline" onClick={handleRetry}>
            {t("retry")}
          </Button>
        </div>
      )}
      <RadioGroup
        aria-label={t("selectWorkspace")}
        value={value?.id ?? ""}
        onValueChange={handleSelect}
        className="max-h-40 overflow-y-auto rounded-lg border border-border-button p-3"
      >
        {query.data?.workspaces.map((workspace) => (
          <Label key={workspace.id} className="flex min-w-0 items-start gap-3 py-2 font-normal">
            <RadioGroupItem value={workspace.id} />
            <span className="min-w-0 break-all">
              {workspace.name} · {workspace.owner_email}
              <span className="block text-xs text-text-secondary">{workspace.id}</span>
            </span>
          </Label>
        ))}
      </RadioGroup>
      <div className="flex items-center gap-3 text-sm">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page === 1 || query.isFetching}
          onClick={handlePrevious}
        >
          {t("previous")}
        </Button>
        <span>{t("page", { page })}</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!query.data || page * 20 >= query.data.total || query.isFetching}
          onClick={handleNext}
        >
          {t("next")}
        </Button>
      </div>
      <p className="text-sm text-text-secondary">{t("workspaceHint")}</p>
    </div>
  );
}

function DatasetForm({
  dataset,
  onSaved,
  onClose,
}: {
  dataset: DatasetDetail | null;
  onSaved: () => Promise<void>;
  onClose: () => void;
}): ReactElement {
  const { t } = useTranslation("adminDatasets");
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [name, setName] = useState(dataset?.name ?? "");
  const [description, setDescription] = useState(dataset?.description ?? "");
  const [permission, setPermission] = useState<"me" | "team">(dataset?.permission ?? "me");
  const [embedding, setEmbedding] = useState(dataset?.embedding_model ?? "");
  const [parser, setParser] = useState("general");
  const mutation = useMutation({
    mutationFn: (body: DatasetInput) =>
      dataset
        ? DatasetService.update(dataset.id, body)
        : DatasetService.create(workspace!.id, body),
    onSuccess: async () => {
      message.success(t("saved"));
      await onSaved();
    },
  });
  const handleName = (event: ChangeEvent<HTMLInputElement>): void => setName(event.target.value);
  const handleDescription = (event: ChangeEvent<HTMLTextAreaElement>): void =>
    setDescription(event.target.value);
  const handleEmbedding = (event: ChangeEvent<HTMLInputElement>): void =>
    setEmbedding(event.target.value);
  const handlePermission = (value: string): void => {
    if (value === "me" || value === "team") setPermission(value);
  };
  const handleSave = async (): Promise<void> => {
    if (!dataset && !workspace) {
      message.error(t("required"));
      return;
    }
    if (!name.trim() || [...name.trim()].length > 128) {
      message.error(t("invalidName"));
      return;
    }
    const body: DatasetInput = { name: name.trim(), description, permission };
    if (!dataset) {
      body.parse_type = 1;
      body.parser_id = parser;
      if (embedding.trim()) body.embedding_model = embedding.trim();
    } else if (embedding.trim() !== (dataset.embedding_model ?? ""))
      body.embedding_model = embedding.trim();
    try {
      await mutation.mutateAsync(body);
    } catch {
      message.error(t("error"));
    }
  };
  return (
    <div className="space-y-5">
      <fieldset disabled={mutation.isPending} className="min-w-0 space-y-5">
        {!dataset && <WorkspacePicker value={workspace} onChange={setWorkspace} />}
        <div className="space-y-2">
          <Label htmlFor="dataset-name">{t("name")}</Label>
          <Input id="dataset-name" maxLength={128} value={name} onChange={handleName} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="dataset-description">{t("descriptionField")}</Label>
          <Textarea id="dataset-description" value={description} onChange={handleDescription} />
        </div>
        <div className="space-y-2">
          <Label id="dataset-visibility">{t("visibility")}</Label>
          <RadioGroup
            aria-labelledby="dataset-visibility"
            value={permission}
            onValueChange={handlePermission}
            className="flex gap-5"
          >
            <Label className="flex items-center gap-2">
              <RadioGroupItem value="me" />
              {t("private")}
            </Label>
            <Label className="flex items-center gap-2">
              <RadioGroupItem value="team" />
              {t("team")}
            </Label>
          </RadioGroup>
          <p className="text-sm text-text-secondary">{t("permissionHint")}</p>
        </div>
        {!dataset && (
          <div className="space-y-2">
            <Label htmlFor="dataset-parser">{t("parser")}</Label>
            <Select value={parser} onValueChange={setParser}>
              <SelectTrigger id="dataset-parser">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[
                  "general",
                  "table",
                  "qa",
                  "picture",
                  "manual",
                  "paper",
                  "book",
                  "laws",
                  "presentation",
                  "email",
                  "resume",
                ].map((value) => (
                  <SelectItem key={value} value={value}>
                    {t(value)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor="dataset-embedding">{t("embedding")}</Label>
          <Input id="dataset-embedding" value={embedding} onChange={handleEmbedding} />
          <p className="text-sm text-text-secondary">{t("embeddingHint")}</p>
        </div>
      </fieldset>
      <DialogFooter>
        <Button variant="outline" disabled={mutation.isPending} onClick={onClose}>
          {t("cancel")}
        </Button>
        <Button disabled={mutation.isPending} onClick={handleSave}>
          {t(mutation.isPending ? "saving" : "save")}
        </Button>
      </DialogFooter>
    </div>
  );
}

function DatasetDetailPanel({
  mode,
  onSaved,
  onClose,
}: {
  mode: Extract<Mode, { dataset: Dataset }>;
  onSaved: () => Promise<void>;
  onClose: () => void;
}): ReactElement {
  const { t } = useTranslation("adminDatasets");
  const query = useQuery({
    queryKey: DatasetKeys.detail(mode.dataset.id),
    queryFn: () => DatasetService.detail(mode.dataset.id),
    retry: false,
  });
  const handleRetry = (): void => {
    void query.refetch();
  };
  if (query.isLoading) return <p role="status">{t("loading")}</p>;
  if (query.isError || !query.data)
    return (
      <div role="alert">
        {t("error")} <Button onClick={handleRetry}>{t("retry")}</Button>
      </div>
    );
  if (mode.kind === "edit")
    return <DatasetForm dataset={query.data} onSaved={onSaved} onClose={onClose} />;
  const fields: [string, string | number | undefined][] = [
    ["name", query.data.name],
    ["id", mode.dataset.id],
    ["workspace", mode.dataset.workspace_name],
    ["workspaceID", mode.dataset.tenant_id],
    ["owner", mode.dataset.owner_email],
    ["creator", mode.dataset.creator_email],
    ["descriptionField", query.data.description],
    ["documents", mode.dataset.document_count],
    ["chunks", mode.dataset.chunk_count],
    ["visibility", t(query.data.permission === "team" ? "team" : "private")],
    ["parser", query.data.parser_id],
    ["embedding", query.data.embedding_model],
    ["pipeline", query.data.pipeline_id ?? undefined],
    ["language", query.data.language],
  ];
  return (
    <>
      <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-3">
        {fields.map(([label, value]) => (
          <div className="contents" key={label}>
            <dt className="text-text-secondary">{t(label)}</dt>
            <dd className="min-w-0 whitespace-pre-wrap break-all">{value ?? "—"}</dd>
          </div>
        ))}
      </dl>
      <DialogFooter>
        <Button onClick={onClose}>{t("close")}</Button>
      </DialogFooter>
    </>
  );
}

function DatasetRow({
  dataset,
  selected,
  onSelect,
  onMode,
  onDelete,
}: {
  dataset: Dataset;
  selected: boolean;
  onSelect: (id: string, checked: boolean) => void;
  onMode: (mode: Mode) => void;
  onDelete: (dataset: Dataset) => void;
}): ReactElement {
  const { t } = useTranslation("adminDatasets");
  const handleView = (): void => onMode({ kind: "view", dataset });
  const handleEdit = (): void => onMode({ kind: "edit", dataset });
  const handleDelete = (): void => onDelete(dataset);
  return (
    <TableRow>
      <TableCell>
        <DatasetSelection
          id={dataset.id}
          name={dataset.name}
          selected={selected}
          onChange={onSelect}
        />
      </TableCell>
      <TableCell className="max-w-64 break-all font-medium">
        {dataset.name}
        <span className="block text-xs text-text-secondary">{dataset.id}</span>
      </TableCell>
      <TableCell className="max-w-56 break-all">
        {dataset.owner_email || "—"}
        <span className="block text-xs text-text-secondary">
          {dataset.creator_email && dataset.creator_email !== dataset.owner_email
            ? t("creator") + ": " + dataset.creator_email
            : ""}
        </span>
      </TableCell>
      <TableCell className="max-w-56 break-all">
        {dataset.workspace_name || "—"}
        <span className="block text-xs text-text-secondary">{dataset.tenant_id}</span>
      </TableCell>
      <TableCell>{dataset.document_count}</TableCell>
      <TableCell>{dataset.chunk_count}</TableCell>
      <TableCell>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={handleView}>
            {t("details")}
          </Button>
          <Button size="sm" variant="outline" onClick={handleEdit}>
            {t("edit")}
          </Button>
          <Button size="sm" variant="destructive" onClick={handleDelete}>
            {t("delete")}
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
}

export default function AdminDatasetsPage(): ReactElement {
  const { t } = useTranslation("adminDatasets");
  const { t: batchText } = useTranslation("adminBatch");
  const [selectedIDs, setSelectedIDs] = useState<string[]>([]);
  const client = useQueryClient();
  const [filters, setFilters] = useState<Filters>(InitialFilters);
  const [selection, setSelection] = useState<FilterSelection>(EmptySelection);
  const [mode, setMode] = useState<Mode | null>(null);
  const [deleting, setDeleting] = useState<Dataset | null>(null);
  const query = useQuery({
    queryKey: DatasetKeys.list(filters),
    queryFn: () => DatasetService.list(filters),
    placeholderData: keepPreviousData,
    retry: false,
  });
  const handleSaved = async (): Promise<void> => {
    setMode(null);
    await client.invalidateQueries({ queryKey: DatasetKeys.all() });
  };
  const handleSelect = (id: string, checked: boolean): void =>
    setSelectedIDs((current) =>
      checked ? [...new Set([...current, id])] : current.filter((value) => value !== id),
    );
  const handleSelectPage = (checked: boolean | "indeterminate"): void => {
    const ids = query.data?.datasets.map((dataset) => dataset.id) ?? [];
    setSelectedIDs((current) =>
      checked === true
        ? [...new Set([...current, ...ids])]
        : current.filter((id) => !ids.includes(id)),
    );
  };
  const clearBatchSelection = (): void => setSelectedIDs([]);
  const pageSelected =
    !!query.data?.datasets.length &&
    query.data.datasets.every((dataset) => selectedIDs.includes(dataset.id));
  const pagePartial = query.data?.datasets.some((dataset) => selectedIDs.includes(dataset.id));
  const removal = useMutation({
    mutationFn: DatasetService.remove,
    onSuccess: async () => {
      message.success(t("deleted"));
      setDeleting(null);
      if (query.data?.datasets.length === 1 && filters.page > 1)
        setFilters((current) => ({ ...current, page: current.page - 1 }));
      await client.invalidateQueries({ queryKey: DatasetKeys.all() });
    },
  });
  const handleDelete = async (): Promise<void> => {
    if (!deleting) return;
    try {
      await removal.mutateAsync(deleting);
    } catch {
      message.error(t("error"));
    }
  };
  const handleDatasetFilter = (option: FilterOption | null): void =>
    setSelection((current) => ({ ...current, dataset: option }));
  const handleUserFilter = (option: FilterOption | null): void =>
    setSelection((current) => ({ ...current, user: option }));
  const handleWorkspaceFilter = (option: FilterOption | null): void =>
    setSelection((current) => ({ ...current, workspace: option }));
  const handleSearch = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    setFilters({
      ...InitialFilters,
      dataset_id: selection.dataset?.value ?? "",
      user_id: selection.user?.value ?? "",
      tenant_id: selection.workspace?.value ?? "",
    });
  };
  const handleReset = (): void => {
    setSelection(EmptySelection);
    setFilters(InitialFilters);
  };
  const handlePrevious = (): void =>
    setFilters((current) => ({ ...current, page: Math.max(1, current.page - 1) }));
  const handleNext = (): void => setFilters((current) => ({ ...current, page: current.page + 1 }));
  const handleCreate = (): void => setMode({ kind: "create" });
  const handleClose = (): void => setMode(null);
  const handleOpenChange = (open: boolean): void => {
    if (!open) setMode(null);
  };
  const handleDeleteOpen = (open: boolean): void => {
    if (!open && !removal.isPending) setDeleting(null);
  };
  const handleCancelDelete = (): void => setDeleting(null);
  const handleRetry = (): void => {
    void query.refetch();
  };
  return (
    <div className="h-full w-full min-w-0 space-y-6 overflow-y-auto pr-2 pb-6">
      <div className="flex min-w-0 items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-3 text-2xl font-semibold">
            <Database className="size-6 shrink-0" />
            {t("title")}
          </h1>
          <p className="mt-2 break-words text-text-secondary">{t("description")}</p>
        </div>
        <Button onClick={handleCreate}>
          <Plus className="size-4" />
          {t("new")}
        </Button>
      </div>
      <Card>
        <CardContent className="p-5">
          <form onSubmit={handleSearch} className="flex min-w-0 flex-wrap items-end gap-4">
            <div className="min-w-48 flex-1 space-y-2">
              <FilterSelect
                kind="dataset"
                label={t("name")}
                selected={selection.dataset}
                onChange={handleDatasetFilter}
              />
            </div>
            <div className="min-w-48 flex-1 space-y-2">
              <FilterSelect
                kind="user"
                label={t("user")}
                selected={selection.user}
                onChange={handleUserFilter}
              />
            </div>
            <div className="min-w-48 flex-1 space-y-2">
              <FilterSelect
                kind="workspace"
                label={t("workspaceID")}
                selected={selection.workspace}
                onChange={handleWorkspaceFilter}
              />
            </div>
            <Button type="submit">{t("search")}</Button>
            <Button type="button" variant="outline" onClick={handleReset}>
              {t("reset")}
            </Button>
          </form>
        </CardContent>
      </Card>
      <BatchActions
        kind="datasets"
        targets={selectedIDs.map((dataset_id) => ({ dataset_id }))}
        onClear={clearBatchSelection}
      />
      {query.isError && (
        <div role="alert">
          {t("error")}{" "}
          <Button variant="outline" onClick={handleRetry}>
            {t("retry")}
          </Button>
        </div>
      )}
      {query.isLoading && <p role="status">{t("loading")}</p>}
      <Table className="min-w-[900px]" aria-label={t("title")}>
        <TableHeader>
          <TableRow>
            <TableHead>
              <Checkbox
                aria-label={batchText("selectPage")}
                checked={pageSelected || (pagePartial ? "indeterminate" : false)}
                onCheckedChange={handleSelectPage}
                disabled={query.isFetching}
              />
            </TableHead>
            <TableHead>{t("name")}</TableHead>
            <TableHead>{t("owner")}</TableHead>
            <TableHead>{t("workspace")}</TableHead>
            <TableHead>{t("documents")}</TableHead>
            <TableHead>{t("chunks")}</TableHead>
            <TableHead>{t("actions")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {query.data?.datasets.map((dataset) => (
            <DatasetRow
              key={dataset.id}
              dataset={dataset}
              selected={selectedIDs.includes(dataset.id)}
              onSelect={handleSelect}
              onMode={setMode}
              onDelete={setDeleting}
            />
          ))}
          {query.data?.datasets.length === 0 && (
            <TableRow>
              <TableCell colSpan={7} className="py-8 text-center">
                {t("empty")}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <span className="text-text-secondary">{t("total", { count: query.data?.total ?? 0 })}</span>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            disabled={filters.page === 1 || query.isFetching}
            onClick={handlePrevious}
          >
            {t("previous")}
          </Button>
          <span>{t("page", { page: filters.page })}</span>
          <Button
            variant="outline"
            disabled={
              !query.data ||
              filters.page * filters.page_size >= query.data.total ||
              query.isFetching
            }
            onClick={handleNext}
          >
            {t("next")}
          </Button>
        </div>
      </div>
      <Dialog open={mode !== null} onOpenChange={handleOpenChange}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {t(mode?.kind === "create" ? "new" : mode?.kind === "edit" ? "edit" : "details")}
            </DialogTitle>
            <DialogDescription>{t("description")}</DialogDescription>
          </DialogHeader>
          {mode?.kind === "create" ? (
            <DatasetForm dataset={null} onSaved={handleSaved} onClose={handleClose} />
          ) : (
            mode && <DatasetDetailPanel mode={mode} onSaved={handleSaved} onClose={handleClose} />
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={deleting !== null} onOpenChange={handleDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("deleteTitle")}</DialogTitle>
            <DialogDescription className="break-all">
              {t("deleteHint", { name: deleting?.name })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={removal.isPending} onClick={handleCancelDelete}>
              {t("cancel")}
            </Button>
            <Button variant="destructive" disabled={removal.isPending} onClick={handleDelete}>
              {t("deleteConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
