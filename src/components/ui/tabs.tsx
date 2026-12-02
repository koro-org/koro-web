'use client';

import {
  createContext,
  use,
  useId,
  useState,
  type ComponentProps,
  type KeyboardEvent,
} from 'react';

import { cn } from '@/lib/utils';

import { tabListClassName, tabTriggerClassName } from './tab-styles';

/**
 * Sekmeler (shadcn/ui `Tabs` API'si; WEB-093). Aynı sayfadaki görünümler arasında geçiş: kayıt ayrıntısının
 * bölümleri, kuyruk görünümleri ("Tümü · Bekleyen (12)"). Ayrı adresi olan sayfalar arası geçiş için `PathNav
 * variant="tabs"` (bağlantı) kullanılır.
 *
 * Radix Tabs kullanılmadı: seçili paneli sunucuda `style="animation-duration:0s"` ile çiziyor ve CSP (`style-src`
 * nonce'lu, unsafe-inline yok) bunu engelliyor. Bu bileşen WAI-ARIA sekme kalıbını kendisi uygular: `tablist`/`tab`/
 * `tabpanel`, gezici sekme sırası (yalnız seçili sekme Tab ile odaklanır), ← → (dikeyde ↑ ↓), Home/End ile otomatik
 * seçim; seçili olmayan panel `hidden`.
 */
type TabsContextValue = {
  value: string;
  setValue: (value: string) => void;
  baseId: string;
  orientation: 'horizontal' | 'vertical';
};

const TabsContext = createContext<TabsContextValue | null>(null);

function useTabs(component: string): TabsContextValue {
  const context = use(TabsContext);
  if (!context) throw new Error(`${component} yalnız <Tabs> içinde kullanılır`);
  return context;
}

/** Değer → kimlik parçası (boşluk ve özel karakterler `-`). */
const idPart = (value: string) => value.replace(/[^\p{L}\p{N}_-]+/gu, '-');

export function Tabs({
  value: controlled,
  defaultValue = '',
  onValueChange,
  orientation = 'horizontal',
  className,
  ...props
}: Omit<ComponentProps<'div'>, 'defaultValue' | 'onChange'> & {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  orientation?: 'horizontal' | 'vertical';
}) {
  const baseId = useId();
  const [uncontrolled, setUncontrolled] = useState(defaultValue);
  const value = controlled ?? uncontrolled;
  const setValue = (next: string) => {
    if (controlled === undefined) setUncontrolled(next);
    onValueChange?.(next);
  };
  return (
    <TabsContext value={{ value, setValue, baseId, orientation }}>
      <div
        data-slot="tabs"
        data-orientation={orientation}
        className={cn(
          'flex gap-3',
          orientation === 'horizontal' ? 'flex-col' : 'flex-row',
          className,
        )}
        {...props}
      />
    </TabsContext>
  );
}

/** Sekme düğmeleri; grubun adı `aria-label` (görünür başlık varsa `aria-labelledby`) ile verilir. */
export function TabsList({ className, onKeyDown, ...props }: ComponentProps<'div'>) {
  const { orientation } = useTabs('TabsList');
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented) return;
    const tabs = [
      ...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)'),
    ];
    const current = tabs.indexOf(document.activeElement as HTMLButtonElement);
    if (current === -1) return;
    const [prev, next] =
      orientation === 'horizontal' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
    const rtl =
      orientation === 'horizontal' && getComputedStyle(event.currentTarget).direction === 'rtl';
    let target: number | undefined;
    if (event.key === (rtl ? prev : next)) target = (current + 1) % tabs.length;
    else if (event.key === (rtl ? next : prev)) target = (current - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') target = 0;
    else if (event.key === 'End') target = tabs.length - 1;
    if (target === undefined) return;
    event.preventDefault();
    tabs[target]!.focus();
    tabs[target]!.click();
  };
  return (
    <div
      role="tablist"
      aria-orientation={orientation}
      data-slot="tabs-list"
      onKeyDown={handleKeyDown}
      className={cn(
        tabListClassName,
        orientation === 'vertical' && 'flex-col border-b-0 border-l',
        className,
      )}
      {...props}
    />
  );
}

export function TabsTrigger({
  value,
  className,
  onClick,
  ...props
}: Omit<ComponentProps<'button'>, 'value'> & { value: string }) {
  const { value: selectedValue, setValue, baseId, orientation } = useTabs('TabsTrigger');
  const selected = value === selectedValue;
  return (
    <button
      type="button"
      role="tab"
      id={`${baseId}-tab-${idPart(value)}`}
      aria-controls={`${baseId}-panel-${idPart(value)}`}
      aria-selected={selected}
      tabIndex={selected ? 0 : -1}
      data-state={selected ? 'active' : 'inactive'}
      data-slot="tabs-trigger"
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) setValue(value);
      }}
      className={cn(
        tabTriggerClassName,
        orientation === 'vertical' &&
          'justify-start pb-2 pl-5 after:top-1/2 after:bottom-auto after:left-1.5 after:translate-x-0 after:-translate-y-1/2',
        className,
      )}
      {...props}
    />
  );
}

export function TabsContent({
  value,
  className,
  ...props
}: ComponentProps<'div'> & { value: string }) {
  const { value: selectedValue, baseId } = useTabs('TabsContent');
  const selected = value === selectedValue;
  return (
    <div
      role="tabpanel"
      id={`${baseId}-panel-${idPart(value)}`}
      aria-labelledby={`${baseId}-tab-${idPart(value)}`}
      hidden={!selected}
      tabIndex={0}
      data-state={selected ? 'active' : 'inactive'}
      data-slot="tabs-content"
      className={cn('min-w-0 flex-1', className)}
      {...props}
    />
  );
}
