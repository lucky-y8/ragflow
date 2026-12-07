import { useState, type ReactElement } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import dayjs from "dayjs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import { BatchService, BatchKeys, type BatchItem, type BatchJob } from "./service";
import "./translations";

export function BatchResults({ items }: { items: BatchItem[] }): ReactElement {
  const { t } = useTranslation("adminBatch");
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("target")}</TableHead>
          <TableHead>{t("status")}</TableHead>
          <TableHead>{t("detail")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => (
          <TableRow key={`${item.kind}:${item.target_id}`}>
            <TableCell className="max-w-64 break-all">
              <span>{item.name || item.target_id}</span>
              <span className="block text-xs text-text-secondary">
                {t(item.kind === "document" ? "document" : "configuration")} · {item.tenant_id}
              </span>
            </TableCell>
            <TableCell>
              <Badge variant="outline">{t(item.status)}</Badge>
              {item.status === "waiting" && (
                <span className="block text-xs">
                  {Math.round(Math.max(0, Math.min(1, item.progress)) * 100)}%
                </span>
              )}
            </TableCell>
            <TableCell className="max-w-80 whitespace-normal break-words">
              {item.error || "—"}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function BatchProgress({ id }: { id: string }): ReactElement {
  const { t } = useTranslation("adminBatch");
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: BatchKeys.detail(id, page),
    queryFn: () => BatchService.detail(id, page),
    retry: false,
    refetchInterval: (query) =>
      query.state.data && ["pending", "running"].includes(query.state.data.job.status)
        ? 3000
        : false,
  });
  const retry = useMutation({
    mutationFn: () => BatchService.retry(id),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: BatchKeys.all() });
    },
  });
  const handleRetry = (): void => retry.mutate();
  const handlePrevious = (): void => setPage((current) => Math.max(1, current - 1));
  const handleNext = (): void => setPage((current) => current + 1);
  const handleRefresh = (): void => {
    void query.refetch();
  };
  const total = query.data?.counts.reduce((sum, item) => sum + item.count, 0) ?? 0;
  const failed = query.data?.counts.some((item) => item.status === "failed" && item.count > 0);
  const active = query.data && ["pending", "running"].includes(query.data.job.status);
  return (
    <div className="min-w-0 space-y-4">
      <p className="break-all text-sm">{t("task", { id })}</p>
      <p className="text-sm text-text-secondary">{t("jobHint")}</p>
      {(query.isError || retry.isError) && (
        <p role="alert">
          {t("error")}{" "}
          <Button variant="outline" onClick={handleRefresh}>
            {t("detail")}
          </Button>
        </p>
      )}
      {query.isLoading && <p role="status">{t("loading")}</p>}
      {query.data && (
        <>
          <Badge>{t(query.data.job.status)}</Badge>
          <div className="flex flex-wrap gap-3">
            {query.data.counts.map((item) => (
              <span key={item.status}>
                {t(item.status)}: {item.count}
              </span>
            ))}
          </div>
          <BatchResults items={query.data.items} />
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="outline"
              disabled={page === 1 || query.isFetching}
              onClick={handlePrevious}
            >
              {t("previous")}
            </Button>
            <span>{t("page", { page })}</span>
            <Button
              variant="outline"
              disabled={page * 20 >= total || query.isFetching}
              onClick={handleNext}
            >
              {t("next")}
            </Button>
            <Button
              variant="outline"
              disabled={active || !failed || retry.isPending}
              onClick={handleRetry}
            >
              {t("retry")}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

function JobRow({
  job,
  onSelect,
}: {
  job: BatchJob;
  onSelect: (id: string) => void;
}): ReactElement {
  const { t } = useTranslation("adminBatch");
  const handleSelect = (): void => onSelect(job.id);
  return (
    <TableRow>
      <TableCell className="max-w-56 break-all">
        {t(job.kind)}
        <span className="block text-xs text-text-secondary">{job.id}</span>
      </TableCell>
      <TableCell>{dayjs(job.created_at).format("YYYY-MM-DD HH:mm:ss")}</TableCell>
      <TableCell>{t(job.status)}</TableCell>
      <TableCell>
        <Button variant="outline" onClick={handleSelect}>
          {t("detail")}
        </Button>
      </TableCell>
    </TableRow>
  );
}
export function BatchHistory({ onSelect }: { onSelect: (id: string) => void }): ReactElement {
  const { t } = useTranslation("adminBatch");
  const query = useQuery({
    queryKey: BatchKeys.list(),
    queryFn: BatchService.list,
    retry: false,
    refetchInterval: 5000,
  });
  return (
    <div>
      {query.isLoading && <p>{t("loading")}</p>}
      {query.isError && <p role="alert">{t("error")}</p>}
      {query.data?.jobs.length === 0 && <p>{t("empty")}</p>}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("target")}</TableHead>
            <TableHead>{t("created")}</TableHead>
            <TableHead>{t("status")}</TableHead>
            <TableHead>{t("detail")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {query.data?.jobs.map((job) => (
            <JobRow key={job.id} job={job} onSelect={onSelect} />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
