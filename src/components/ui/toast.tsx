'use client';

import * as ToastPrimitive from '@radix-ui/react-toast';
import { cva } from 'class-variance-authority';
import { CheckIcon, CircleAlertIcon, InfoIcon, XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSyncExternalStore, type ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { buttonVariants } from './button';

/**
 * Kısa bildirim (toast; Radix Toast + sonner benzeri `toast()` çağrısı; koro-design `Bildirim`; WEB-093).
 *
 * ```ts
 * toast.success('Kaynak eklendi');                       // gece zemin, 5 sn sonra kapanır, kibar duyuru
 * toast.info('Ayşe kaydı inceliyor');                     // başkasının yaptığı değişiklik
 * toast.error('Kaydedilemedi', { action: { label: 'Tekrar dene', onClick: retry } }); // kendiliğinden kapanmaz
 * toast.success('Kayıt arşivlendi', { action: { label: 'Geri al', onClick: undo } }); // geri alınabilen işlem
 * ```
 *
 * - Sayfa içi kalıcı sonuç (form hatası, alan uyarısı) yine `Notice`/`ResultPanel`; toast yalnız kısa geri bildirim.
 * - Hata `type="foreground"` (hemen duyurulur), ötekiler `background`. Üzerine gelince ya da odaklanınca süre durur;
 *   F8 bildirim alanına odaklar. En çok üç bildirim görünür.
 * - `<Toaster />` kök düzende bir kez durur. **CSP:** Radix görünüm alanı sunucuda `style` özniteliği basardı; bu
 *   yüzden `Toaster` yalnız istemcide (hidrasyondan sonra) çizilir. sonner kullanılmadı: içe aktarıldığında nonce'suz
 *   `<style>` ekliyor.
 */
type ToastKind = 'success' | 'info' | 'error';

export type ToastOptions = {
  description?: ReactNode;
  /** Tek eylem: "Geri al", "Tekrar dene". */
  action?: { label: string; onClick: () => void };
  /** Milisaniye; hata bildirimi süresizdir. */
  duration?: number;
  /** Aynı kimlikli bildirim yenisiyle değişir (art arda kaydetme). */
  id?: string;
};

type ToastItem = ToastOptions & { id: string; kind: ToastKind; title: ReactNode };

const MAX_VISIBLE = 3;
const EMPTY: readonly ToastItem[] = [];
let items: readonly ToastItem[] = EMPTY;
let counter = 0;
const listeners = new Set<() => void>();

function setItems(next: readonly ToastItem[]) {
  items = next;
  for (const listener of listeners) listener();
}

function add(kind: ToastKind, title: ReactNode, options: ToastOptions = {}): string {
  const id = options.id ?? `toast-${++counter}`;
  setItems(
    [...items.filter((item) => item.id !== id), { ...options, id, kind, title }].slice(
      -MAX_VISIBLE,
    ),
  );
  return id;
}

export const toast = Object.assign(
  (title: ReactNode, options?: ToastOptions) => add('info', title, options),
  {
    success: (title: ReactNode, options?: ToastOptions) => add('success', title, options),
    info: (title: ReactNode, options?: ToastOptions) => add('info', title, options),
    error: (title: ReactNode, options?: ToastOptions) => add('error', title, options),
    /** Kimlik verilmezse hepsini kapatır. */
    dismiss: (id?: string) => setItems(id ? items.filter((item) => item.id !== id) : EMPTY),
  },
);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const noopSubscribe = () => () => {};

const toastVariants = cva(
  'pointer-events-auto flex w-full items-center gap-3 rounded-[20px] px-4 py-3 text-sm leading-5 animate-slide-in-bottom motion-reduce:animate-none data-[swipe=move]:translate-x-(--radix-toast-swipe-move-x) data-[swipe=end]:translate-x-(--radix-toast-swipe-end-x)',
  {
    variants: {
      kind: {
        success: 'bg-koro-gece text-koro-gece-ustu shadow-card',
        info: 'border bg-secondary text-secondary-foreground',
        error: 'border-2 border-destructive bg-card text-card-foreground',
      },
    },
  },
);

const iconClassName = {
  success: 'bg-koro-limon text-koro-limon-ustu',
  info: 'bg-card text-foreground',
  error: 'text-destructive',
} as const;

const ICONS = { success: CheckIcon, info: InfoIcon, error: CircleAlertIcon } as const;

function ToastView({ item }: { item: ToastItem }) {
  const t = useTranslations('ui');
  const Icon = ICONS[item.kind];
  const onDark = item.kind === 'success';
  return (
    <ToastPrimitive.Root
      data-slot="toast"
      type={item.kind === 'error' ? 'foreground' : 'background'}
      duration={item.kind === 'error' ? Infinity : item.duration}
      onOpenChange={(open) => {
        if (!open) toast.dismiss(item.id);
      }}
      className={toastVariants({ kind: item.kind })}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-full [&_svg]:size-4',
          iconClassName[item.kind],
        )}
      >
        <Icon />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <ToastPrimitive.Title className="font-semibold">{item.title}</ToastPrimitive.Title>
        {item.description ? (
          <ToastPrimitive.Description className={onDark ? '' : 'text-muted-foreground'}>
            {item.description}
          </ToastPrimitive.Description>
        ) : null}
      </div>
      {item.action ? (
        <ToastPrimitive.Action
          altText={item.action.label}
          onClick={item.action.onClick}
          className={cn(
            buttonVariants({ variant: onDark ? 'link' : 'outline', size: 'sm' }),
            onDark && 'text-koro-limon',
          )}
        >
          {item.action.label}
        </ToastPrimitive.Action>
      ) : null}
      <ToastPrimitive.Close
        aria-label={t('toastClose')}
        className={cn(
          buttonVariants({ variant: 'ghost', size: 'icon-sm' }),
          onDark && 'text-koro-gece-ustu hover:bg-white/10 hover:text-koro-gece-ustu',
        )}
      >
        <XIcon aria-hidden="true" />
      </ToastPrimitive.Close>
    </ToastPrimitive.Root>
  );
}

/** Bildirim alanı: kök düzende bir kez (`app/[locale]/layout.tsx`). */
export function Toaster() {
  const t = useTranslations('ui');
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const list = useSyncExternalStore(
    subscribe,
    () => items,
    () => EMPTY,
  );
  if (!hydrated) return null;
  return (
    <ToastPrimitive.Provider label={t('toastLabel')} swipeDirection="right" duration={5000}>
      {list.map((item) => (
        <ToastView key={item.id} item={item} />
      ))}
      <ToastPrimitive.Viewport
        label={t('toastRegion', { hotkey: 'F8' })}
        className="fixed right-0 bottom-0 z-[100] m-0 flex max-h-dvh w-full list-none flex-col gap-2 p-4 outline-hidden sm:max-w-md"
      />
    </ToastPrimitive.Provider>
  );
}
