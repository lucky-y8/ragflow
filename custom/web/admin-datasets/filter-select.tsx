import {
  forwardRef,
  useRef,
  useState,
  type ReactElement,
  type UIEvent,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Anchor as PopoverAnchor } from "@radix-ui/react-popover";
import { useDebounce } from "ahooks";
import { useTranslation } from "react-i18next";
import { Command as CommandPrimitive } from "cmdk";
import { Check, ChevronDown, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, type InputProps } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent } from "@/components/ui/popover";
import { Command, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { DatasetService, type FilterKind, type FilterOption } from "./service";

const FilterKeys = {
  options: (kind: FilterKind, keywords: string) =>
    ["admin", "datasets", "options", kind, keywords] as const,
};

interface LabeledSelectInputProps extends InputProps {
  fieldLabel: string;
}

// Preserve cmdk's generated input ID so option updates can retain input focus.
// 保留 cmdk 生成的输入框 ID，让候选项更新时仍能找到输入框并保持焦点。
const LabeledSelectInput = forwardRef<HTMLInputElement, LabeledSelectInputProps>(
  function LabeledSelectInput({ fieldLabel, id, ...props }, ref): ReactElement {
    return (
      <>
        <Label htmlFor={id} className="mb-2 block">
          {fieldLabel}
        </Label>
        <Input {...props} id={id} ref={ref} />
      </>
    );
  },
);

interface OptionRowProps {
  option: FilterOption;
  selected: boolean;
  onSelect: (option: FilterOption) => void;
}

function OptionRow({ option, selected, onSelect }: OptionRowProps): ReactElement {
  const handleSelect = (): void => onSelect(option);
  return (
    <CommandItem value={option.value} onSelect={handleSelect} className="min-w-0 items-start">
      <Check
        aria-hidden
        className={`mt-0.5 size-4 shrink-0 ${selected ? "opacity-100" : "opacity-0"}`}
      />
      <span className="min-w-0 break-all">
        <span className="block">{option.label}</span>
        <span className="block text-xs text-text-secondary">{option.description}</span>
      </span>
    </CommandItem>
  );
}

interface OptionsProps {
  kind: FilterKind;
  label: string;
  search: string;
  selected: FilterOption | null;
  onSelect: (option: FilterOption) => void;
}

// Query only while the dropdown is mounted; each search owns its pages and cancellation signal.
// 仅在下拉展开时查询；每个搜索词独立管理分页，并取消已失效的请求。
function RemoteOptions({ kind, label, search, selected, onSelect }: OptionsProps): ReactElement {
  const { t } = useTranslation("adminDatasets");
  const keywords = useDebounce(search.trim(), { wait: 300 });
  const debouncing = search.trim() !== keywords;
  const query = useInfiniteQuery({
    queryKey: FilterKeys.options(kind, keywords),
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      DatasetService.filterOptions(kind, keywords, pageParam, signal),
    getNextPageParam: (last) =>
      last.page * last.page_size < last.total ? last.page + 1 : undefined,
    retry: false,
  });
  // Never let an older response become a selectable result for a newer keyword.
  // 输入已变化时不展示旧结果，避免把旧请求返回的选项误当成新搜索结果。
  const options = debouncing
    ? []
    : [
        ...new Map(
          query.data?.pages.flatMap((page) => page.options).map((option) => [option.value, option]),
        ).values(),
      ];
  const busy = debouncing || query.isFetching;
  const handleMore = (): void => {
    if (!debouncing && query.hasNextPage && !query.isFetching) void query.fetchNextPage();
  };
  const handleScroll = (event: UIEvent<HTMLDivElement>): void => {
    const element = event.currentTarget;
    if (!query.isError && element.scrollHeight - element.scrollTop - element.clientHeight < 32)
      handleMore();
  };
  const handleRetry = (): void => {
    if (query.isFetchNextPageError) void query.fetchNextPage();
    else void query.refetch();
  };
  return (
    <>
      {/* Keep the focusable list from adding a browser outline inside the popup border. */}
      {/* 避免可聚焦列表在弹层边框内叠加浏览器默认轮廓线。 */}
      <CommandList
        aria-label={label}
        onScroll={handleScroll}
        aria-busy={busy}
        className="rounded-md outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent-primary"
      >
        <CommandGroup>
          {options.map((option) => (
            <OptionRow
              key={option.value}
              option={option}
              selected={selected?.value === option.value}
              onSelect={onSelect}
            />
          ))}
        </CommandGroup>
        {busy && (
          <p role="status" className="p-3 text-sm text-text-secondary">
            {t("loading")}
          </p>
        )}
        {!busy && !query.isError && options.length === 0 && (
          <p className="p-3 text-sm text-text-secondary">{t("noOptions")}</p>
        )}
      </CommandList>
      {!debouncing && query.isError ? (
        <div role="alert" className="space-y-2 p-3 text-sm">
          <p>{t("error")}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={query.isFetching}
            onClick={handleRetry}
          >
            {t("retry")}
          </Button>
        </div>
      ) : (
        query.hasNextPage && (
          <Button type="button" variant="ghost" disabled={busy} onClick={handleMore}>
            {t("loadMore")}
          </Button>
        )
      )}
    </>
  );
}

interface FilterSelectProps {
  kind: FilterKind;
  label: string;
  selected: FilterOption | null;
  onChange: (option: FilterOption | null) => void;
}

export function FilterSelect({ kind, label, selected, onChange }: FilterSelectProps): ReactElement {
  const { t } = useTranslation("adminDatasets");
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const handleOpenChange = (next: boolean): void => {
    setOpen(next);
    if (!next) setSearch("");
  };
  const handleOpen = (): void => setOpen(true);
  const handleSearch = (value: string): void => {
    setSearch(value);
    setOpen(true);
  };
  const handleSelect = (option: FilterOption): void => {
    onChange(option);
    inputRef.current?.focus();
    handleOpenChange(false);
  };
  const handleClear = (): void => {
    onChange(null);
    setSearch("");
    inputRef.current?.focus();
  };
  const handleToggle = (): void => {
    inputRef.current?.focus();
    handleOpenChange(!open);
  };
  const handleKeepInputFocus = (event: MouseEvent): void => event.preventDefault();
  const handleAutoFocus = (event: Event): void => event.preventDefault();
  // Keep typing in the select field; the popup must not steal or restore its focus.
  // 搜索始终在选择框内输入，弹层不抢占焦点，关闭时也不把焦点拉回。
  const handleInteractOutside = (event: CustomEvent<{ originalEvent: Event }>): void => {
    if (event.target instanceof Node && anchorRef.current?.contains(event.target))
      event.preventDefault();
  };
  const handleKeyDownCapture = (event: KeyboardEvent<HTMLDivElement>): void => {
    // Buttons keep their native Enter/Space behavior instead of selecting a menu item.
    // 按钮保留原生回车、空格操作，避免误选候选项。
    if (event.target !== inputRef.current) {
      event.stopPropagation();
    }
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      handleOpenChange(false);
    } else if (!open && ["ArrowDown", "ArrowUp", "Enter"].includes(event.key)) {
      event.preventDefault();
      handleOpen();
    }
  };
  return (
    <Command
      shouldFilter={false}
      label={label}
      onKeyDownCapture={handleKeyDownCapture}
      onKeyDown={handleKeyDown}
      className="h-auto min-w-0 overflow-visible border-0 bg-transparent"
    >
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverAnchor asChild>
          <div ref={anchorRef} className="relative min-w-0">
            <CommandPrimitive.Input
              asChild
              value={open ? search : (selected?.label ?? "")}
              onValueChange={handleSearch}
            >
              <LabeledSelectInput
                ref={inputRef}
                fieldLabel={label}
                aria-expanded={open}
                placeholder={open && selected ? selected.label : t("selectFilter")}
                title={selected ? `${selected.label} · ${selected.description}` : undefined}
                className="h-9 min-w-0 truncate pr-16"
                onFocus={handleOpen}
                onClick={handleOpen}
              />
            </CommandPrimitive.Input>
            <div className="absolute right-1 bottom-0 flex h-9 items-center">
              {selected && (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-7"
                  aria-label={t("clearFilter", { label })}
                  onMouseDown={handleKeepInputFocus}
                  onClick={handleClear}
                >
                  <X className="size-4" aria-hidden />
                </Button>
              )}
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-7"
                aria-label={t("toggleOptions", { label })}
                aria-expanded={open}
                onMouseDown={handleKeepInputFocus}
                onClick={handleToggle}
              >
                <ChevronDown
                  className={`size-4 transition-transform ${open ? "rotate-180" : ""}`}
                  aria-hidden
                />
              </Button>
            </div>
          </div>
        </PopoverAnchor>
        <PopoverContent
          align="start"
          onOpenAutoFocus={handleAutoFocus}
          onCloseAutoFocus={handleAutoFocus}
          onInteractOutside={handleInteractOutside}
          className="w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] p-0"
        >
          {open && (
            <RemoteOptions
              kind={kind}
              label={label}
              search={search}
              selected={selected}
              onSelect={handleSelect}
            />
          )}
        </PopoverContent>
      </Popover>
    </Command>
  );
}
