import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import dayjs from "dayjs";
import { KeyRound, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import message from "@/components/ui/message";
import Spotlight from "@/components/spotlight";
import { PlatformKeyService, type KeyState, type Policy } from "./service";
import PolicyEditor from "./editor";
import "./translations";

const PlatformKeys = { list: () => ["admin", "platform-keys"] as const };

interface KeyRowProps {
  state: KeyState;
  selected: boolean;
  pending: boolean;
  onSelect: (id: number) => void;
  onDelete: (state: KeyState) => void;
}

function KeyRow({ state, selected, pending, onSelect, onDelete }: KeyRowProps) {
  const { t } = useTranslation("platformKey");
  const handleSelect = (): void => onSelect(state.id);
  const handleDelete = (): void => onDelete(state);
  const name = state.name || t("keyName", { id: state.id });
  const status = !state.enabled
    ? "disabled"
    : state.expires_at && dayjs(state.expires_at).valueOf() <= Date.now()
      ? "expired"
      : "enabled";
  return (
    <TableRow data-state={selected ? "selected" : undefined}>
      <TableCell className="max-w-64 break-all font-medium">{name}</TableCell>
      <TableCell className="break-all font-mono">{state.hint}</TableCell>
      <TableCell>{t(status)}</TableCell>
      <TableCell>
        {state.all_scopes ? t("allShort") : t("count", { count: state.scopes.length })}
      </TableCell>
      <TableCell>
        {state.expires_at ? dayjs(state.expires_at).format("YYYY-MM-DD HH:mm") : t("permanent")}
      </TableCell>
      <TableCell>
        {state.last_used_at ? dayjs(state.last_used_at).format("YYYY-MM-DD HH:mm") : t("never")}
      </TableCell>
      <TableCell>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={pending}
            aria-label={t("editNamed", { name })}
            onClick={handleSelect}
          >
            {t("edit")}
          </Button>
          <Button
            variant="destructive"
            size="sm"
            disabled={pending}
            aria-label={t("deleteNamed", { name })}
            onClick={handleDelete}
          >
            {t("delete")}
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
}

interface SaveVariables {
  id: number | null;
  policy: Policy;
  rotate: boolean;
}

export default function PlatformKeyPage() {
  const { t } = useTranslation("platformKey");
  const client = useQueryClient();
  const [selected, setSelected] = useState<number | "new" | null>(null);
  const [deleting, setDeleting] = useState<KeyState | null>(null);
  const [secret, setSecret] = useState("");
  const [copied, setCopied] = useState(false);
  const query = useQuery({
    queryKey: PlatformKeys.list(),
    queryFn: PlatformKeyService.get,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const mutation = useMutation({
    mutationFn: ({ id, policy, rotate }: SaveVariables) =>
      PlatformKeyService.save(id, policy, rotate),
    onSuccess: async (result) => {
      if (result.token) {
        setSecret(result.token);
        setCopied(false);
      } else message.success(t("saved"));
      setSelected(result.id);
      await client.invalidateQueries({ queryKey: PlatformKeys.list() });
    },
  });
  const removal = useMutation({
    mutationFn: (key: KeyState) => PlatformKeyService.remove(key.id, key.version),
    onSuccess: async () => {
      setDeleting(null);
      setSelected(null);
      await client.invalidateQueries({ queryKey: PlatformKeys.list() });
    },
  });
  const handleSave = async (
    id: number | null,
    policy: Policy,
    rotate: boolean,
  ): Promise<boolean> => {
    try {
      await mutation.mutateAsync({ id, policy, rotate });
      return true;
    } catch {
      message.error(t("error"));
      return false;
    }
  };
  const handleDelete = async (): Promise<void> => {
    if (!deleting) return;
    try {
      await removal.mutateAsync(deleting);
    } catch {
      message.error(t("error"));
    }
  };
  const handleDeleteOpenChange = (open: boolean): void => {
    if (!open && !removal.isPending) setDeleting(null);
  };
  const handleCancelDelete = (): void => setDeleting(null);
  const handleNew = (): void => setSelected("new");
  const handleSelect = (id: number): void => setSelected(id);
  const handleReload = (): void => {
    void query.refetch();
  };
  const handleCloseSecret = (): void => {
    setSecret("");
    setCopied(false);
    mutation.reset();
  };
  const handleSecretOpenChange = (open: boolean): void => {
    if (!open) handleCloseSecret();
  };
  const handleCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
    } catch {
      message.error(t("copyFailed"));
    }
  };
  const state = query.data;
  const active =
    selected === "new"
      ? null
      : (state?.keys.find((key) => key.id === selected) ?? state?.keys[0] ?? null);
  const pending = mutation.isPending || removal.isPending;

  return (
    <div className="relative h-full w-full min-w-0 overflow-y-auto pr-2">
      <Spotlight />
      <div className="relative w-full min-w-0 space-y-6 pb-6">
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-3 text-2xl font-semibold">
              <KeyRound className="size-6 shrink-0" />
              {t("title")}
            </h1>
            <p className="mt-2 break-words text-text-secondary">{t("description")}</p>
          </div>
          <Button disabled={!state || pending} onClick={handleNew}>
            <Plus className="mr-2 size-4" />
            {t("newKey")}
          </Button>
        </div>
        {query.isError && (
          <Card>
            <CardContent className="flex items-center gap-4 p-6">
              <p role="alert">{t("error")}</p>
              <Button variant="outline" onClick={handleReload}>
                {t("reload")}
              </Button>
            </CardContent>
          </Card>
        )}
        {query.isLoading && <p role="status">{t("loading")}</p>}
        {state && (
          <>
            <Table className="min-w-[900px]" aria-label={t("title")}>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("name")}</TableHead>
                  <TableHead>{t("credential")}</TableHead>
                  <TableHead>{t("status")}</TableHead>
                  <TableHead>{t("permissions")}</TableHead>
                  <TableHead>{t("expiry")}</TableHead>
                  <TableHead>{t("lastUsed")}</TableHead>
                  <TableHead>{t("actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {state.keys.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="py-8 text-center text-text-secondary">
                      {t("empty")}
                    </TableCell>
                  </TableRow>
                )}
                {state.keys.map((key) => (
                  <KeyRow
                    key={key.id}
                    state={key}
                    selected={active?.id === key.id}
                    pending={pending}
                    onSelect={handleSelect}
                    onDelete={setDeleting}
                  />
                ))}
              </TableBody>
            </Table>
            <PolicyEditor
              key={active ? `${active.id}:${active.version}` : "new"}
              state={active}
              catalog={state.catalog}
              pending={pending}
              onSave={handleSave}
            />
            <p className="break-all font-mono text-sm text-text-secondary">{t("auth")}</p>
          </>
        )}
      </div>
      <Dialog open={Boolean(secret)} onOpenChange={handleSecretOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("reveal")}</DialogTitle>
            <DialogDescription>{t("revealHint")}</DialogDescription>
          </DialogHeader>
          <Input
            aria-label={t("credential")}
            readOnly
            value={secret}
            autoComplete="off"
            className="font-mono"
          />
          <DialogFooter>
            <Button variant="outline" onClick={handleCopy}>
              {t(copied ? "copied" : "copy")}
            </Button>
            <Button onClick={handleCloseSecret}>{t("close")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(deleting)} onOpenChange={handleDeleteOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("deleteTitle")}</DialogTitle>
            <DialogDescription className="break-all">
              {t("deleteHint", { name: deleting?.name || t("keyName", { id: deleting?.id }) })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={pending} onClick={handleCancelDelete}>
              {t("cancel")}
            </Button>
            <Button variant="destructive" disabled={pending} onClick={handleDelete}>
              {t("delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
