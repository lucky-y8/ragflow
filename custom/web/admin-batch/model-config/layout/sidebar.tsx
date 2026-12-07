/*
 * Copyright 2026 The InfiniFlow Authors. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0.
 * http://www.apache.org/licenses/LICENSE-2.0
 */

import { LlmIcon } from '@/components/svg-icon';
import { Button } from '@/components/ui/button';
import { SearchInput } from '@/components/ui/input';
import type { IAvailableProvider } from '@/interfaces/database/llm';
import { cn } from '@/lib/utils';
import { ChevronRight } from 'lucide-react';
import { useMemo, useState, type ChangeEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

interface ProviderSidebarProps {
  selection: string;
  onSelect: (provider: string) => void;
  providers: Pick<IAvailableProvider, 'name'>[];
}

function ProviderOption({
  name,
  active,
  onSelect,
}: {
  name: string;
  active: boolean;
  onSelect: (provider: string) => void;
}): ReactElement {
  const select = (): void => onSelect(name);
  return (
    <Button
      type="button"
      variant="ghost"
      onClick={select}
      aria-pressed={active}
      data-testid={`sidebar-provider-${name}`}
      className={cn(
        'h-auto w-full justify-start gap-3 rounded-md px-3 py-2 text-left',
        active
          ? 'bg-bg-input text-text-primary'
          : 'text-text-secondary hover:bg-bg-input hover:text-text-primary',
      )}
    >
      <LlmIcon
        name={name}
        width={24}
        height={24}
        imgClass="size-6 shrink-0 text-text-primary"
      />
      <span className="min-w-0 flex-1 truncate text-sm" title={name}>
        {name}
      </span>
    </Button>
  );
}

// Adapt the model settings sidebar to the administrator's provider catalog.
// 将模型设置侧栏用于管理员供应商目录，数据由批量页面传入。
export function ProviderSidebar({
  selection,
  onSelect,
  providers,
}: ProviderSidebarProps): ReactElement {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const selectDefaults = (): void => onSelect('default');
  const changeSearch = (event: ChangeEvent<HTMLInputElement>): void =>
    setSearch(event.target.value);
  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return providers.filter((provider) =>
      provider.name.toLowerCase().includes(keyword),
    );
  }, [providers, search]);
  return (
    <div className="flex min-w-0 flex-col gap-3 py-4 text-text-primary">
      <Button
        type="button"
        variant="ghost"
        onClick={selectDefaults}
        aria-pressed={selection === 'default'}
        data-testid="sidebar-default-models"
        className={cn(
          'h-auto w-full justify-between gap-2 rounded-md border border-border-button px-3 py-2 text-left text-sm',
          selection === 'default'
            ? 'bg-bg-input text-text-primary'
            : 'text-text-secondary hover:bg-bg-input hover:text-text-primary',
        )}
      >
        <span className="min-w-0 flex-1 break-words font-medium">
          {t('setting.systemModelSettings')}
        </span>
        <ChevronRight className="size-4 shrink-0" />
      </Button>
      <div className="px-1 text-base font-medium">
        {t('setting.availableModels')}
      </div>
      <SearchInput
        value={search}
        onChange={changeSearch}
        placeholder={t('setting.search')}
        data-testid="sidebar-provider-search"
        className="w-full border-none"
      />
      <div className="flex min-w-0 flex-col gap-1 overflow-auto scrollbar-auto">
        {filtered.map((provider) => (
          <ProviderOption
            key={provider.name}
            name={provider.name}
            active={selection === provider.name}
            onSelect={onSelect}
          />
        ))}
        {filtered.length === 0 && (
          <div className="px-3 py-2 text-xs text-text-secondary">
            {t('setting.empty')}
          </div>
        )}
      </div>
    </div>
  );
}
