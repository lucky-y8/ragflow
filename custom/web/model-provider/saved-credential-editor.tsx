import { Button } from "@/components/ui/button";
import {
  SAVED_CREDENTIAL_MASK,
  SavedCredentialInput,
} from "@/pages/user-setting/setting-model/instance-card/saved-credential-input";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ComponentProps,
} from "react";
import { useTranslation } from "react-i18next";

export const SavedCredentialEditor = forwardRef<
  HTMLInputElement,
  ComponentProps<typeof SavedCredentialInput>
>(function SavedCredentialEditor({ disabled, value, onChange, ...props }, ref) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const isStoredCredential = value === SAVED_CREDENTIAL_MASK;
  useImperativeHandle(ref, () => inputRef.current!);

  useEffect(() => {
    if (value === SAVED_CREDENTIAL_MASK) setEditing(false);
  }, [value]);

  useLayoutEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing, isStoredCredential]);

  const handleEdit = () => setEditing(true);
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (editing && !disabled) onChange?.(event);
  };

  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <SavedCredentialInput
          {...props}
          ref={inputRef}
          value={value}
          disabled={disabled || !editing}
          autoComplete="new-password"
          onChange={handleChange}
        />
      </div>
      {!editing && (
        <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={handleEdit}>
          {t("common.edit")}
        </Button>
      )}
    </div>
  );
});
