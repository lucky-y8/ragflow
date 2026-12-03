import { useState, type ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import message from "@/components/ui/message";
import { ExpiryPresets, localExpiry, resolveExpiry, type ExpiryPreset } from "./expiry";
import type { Endpoint, KeyState, Policy } from "./service";

const Groups = [
  "users",
  "workspaces",
  "keys",
  "models",
  "datasets",
  "documents",
  "chunks",
  "retrieval",
] as const;

interface ScopeRowProps {
  endpoint: Endpoint;
  checked: boolean;
  disabled: boolean;
  onToggle: (id: string, checked: boolean) => void;
}

function ScopeRow({ endpoint, checked, disabled, onToggle }: ScopeRowProps) {
  const handleToggle = (value: boolean | "indeterminate"): void =>
    onToggle(endpoint.id, value === true);
  return (
    <Label className="flex min-w-0 items-start gap-3 py-2 text-sm font-normal">
      <Checkbox
        className="mt-1"
        checked={checked}
        disabled={disabled}
        onCheckedChange={handleToggle}
      />
      <span className="w-16 shrink-0 font-mono text-text-secondary">{endpoint.method}</span>
      <span className="min-w-0 break-all font-mono">{endpoint.path}</span>
    </Label>
  );
}

interface EditorProps {
  state: KeyState | null;
  catalog: Endpoint[];
  pending: boolean;
  onSave: (id: number | null, policy: Policy, rotate: boolean) => Promise<boolean>;
}

export default function PolicyEditor({ state, catalog, pending, onSave }: EditorProps) {
  const { t } = useTranslation("platformKey");
  const [name, setName] = useState(state ? state.name || t("keyName", { id: state.id }) : "");
  const [enabled, setEnabled] = useState(state?.enabled ?? true);
  const [allScopes, setAllScopes] = useState(state?.all_scopes ?? false);
  const [scopes, setScopes] = useState(state?.scopes ?? []);
  const [preset, setPreset] = useState<ExpiryPreset>(
    state ? (state.expires_at ? "custom" : "permanent") : "7d",
  );
  const [expiry, setExpiry] = useState(localExpiry(state?.expires_at ?? null));
  const [confirming, setConfirming] = useState(false);
  const handleName = (event: ChangeEvent<HTMLInputElement>): void => setName(event.target.value);
  const handleMode = (value: string): void => setAllScopes(value === "all");
  const handlePreset = (value: string): void => {
    if (ExpiryPresets.includes(value as ExpiryPreset)) setPreset(value as ExpiryPreset);
  };
  const handleExpiry = (event: ChangeEvent<HTMLInputElement>): void =>
    setExpiry(event.target.value);
  const handleToggle = (id: string, checked: boolean): void =>
    setScopes((previous) =>
      checked ? [...previous, id] : previous.filter((scope) => scope !== id),
    );
  const closeConfirmation = (): void => setConfirming(false);

  const submit = async (rotate: boolean): Promise<void> => {
    if (!name.trim() || [...name.trim()].length > 80) {
      message.error(t("invalidName"));
      return;
    }
    let expiresAt: string | null;
    try {
      expiresAt = resolveExpiry(preset, expiry, state?.expires_at ?? null);
    } catch {
      message.error(t("invalidExpiry"));
      return;
    }
    const saved = await onSave(
      state?.id ?? null,
      {
        name: name.trim(),
        version: state?.version ?? 0,
        enabled,
        all_scopes: allScopes,
        scopes,
        expires_at: expiresAt,
      },
      rotate,
    );
    if (saved) setConfirming(false);
  };
  const handleSave = (): void => {
    void submit(false);
  };
  const handleConfirm = (): void => {
    void submit(true);
  };
  const handleRotate = (): void => setConfirming(true);

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>{t(state ? "edit" : "newKey")}</CardTitle>
        <CardDescription>{t("scopeHint")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <fieldset disabled={pending} className="min-w-0 space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="min-w-0 space-y-2">
              <Label htmlFor="platform-key-name">{t("name")}</Label>
              <Input id="platform-key-name" value={name} maxLength={80} onChange={handleName} />
            </div>
            <div className="flex items-center gap-3">
              <Switch id="platform-key-enabled" checked={enabled} onCheckedChange={setEnabled} />
              <Label htmlFor="platform-key-enabled">{t("enable")}</Label>
            </div>
          </div>
          <div className="space-y-3">
            <Label id="platform-key-expiry-label">{t("expiry")}</Label>
            <RadioGroup
              aria-labelledby="platform-key-expiry-label"
              value={preset}
              onValueChange={handlePreset}
              className="flex flex-wrap gap-6"
            >
              {ExpiryPresets.map((value) => (
                <Label key={value} className="flex items-center gap-2">
                  <RadioGroupItem value={value} />
                  {t(value)}
                </Label>
              ))}
            </RadioGroup>
            {preset === "custom" && (
              <div className="max-w-sm space-y-2">
                <Label htmlFor="platform-key-expiry">{t("customDate")}</Label>
                <Input
                  id="platform-key-expiry"
                  type="datetime-local"
                  value={expiry}
                  onChange={handleExpiry}
                />
              </div>
            )}
            <p className="text-sm text-text-secondary">{t("expiryHint")}</p>
          </div>
          <div className="space-y-3">
            <Label id="platform-key-scopes-label">{t("permissions")}</Label>
            <RadioGroup
              aria-labelledby="platform-key-scopes-label"
              value={allScopes ? "all" : "selected"}
              onValueChange={handleMode}
              className="flex flex-wrap gap-6"
            >
              <Label className="flex items-center gap-2">
                <RadioGroupItem value="all" />
                {t("all")}
              </Label>
              <Label className="flex items-center gap-2">
                <RadioGroupItem value="selected" />
                {t("selected")}
              </Label>
            </RadioGroup>
          </div>
          <p className="text-sm text-text-secondary">
            {t("count", { count: allScopes ? catalog.length : scopes.length })}
          </p>
          <div className="max-h-[48vh] min-w-0 space-y-5 overflow-y-auto rounded-lg border border-border-button p-4">
            {Groups.map((group) => (
              <div key={group}>
                <h3 className="mb-2 font-medium">{t(group)}</h3>
                {catalog
                  .filter((endpoint) => endpoint.group === group)
                  .map((endpoint) => (
                    <ScopeRow
                      key={endpoint.id}
                      endpoint={endpoint}
                      checked={allScopes || scopes.includes(endpoint.id)}
                      disabled={allScopes || pending}
                      onToggle={handleToggle}
                    />
                  ))}
              </div>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap gap-3">
          <Button disabled={pending} onClick={handleSave}>
            {pending ? t("saving") : t(state ? "save" : "create")}
          </Button>
          {state && (
            <Button variant="outline" disabled={pending} onClick={handleRotate}>
              {t("rotate")}
            </Button>
          )}
        </div>
      </CardContent>
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("rotateTitle")}</DialogTitle>
            <DialogDescription>{t("rotateHint")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={pending} onClick={closeConfirmation}>
              {t("cancel")}
            </Button>
            <Button disabled={pending} onClick={handleConfirm}>
              {t("confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
