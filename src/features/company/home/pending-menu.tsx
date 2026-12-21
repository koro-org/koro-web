'use client';

import {
  CalendarClockIcon,
  CalendarPlusIcon,
  CircleAlertIcon,
  ClipboardCheckIcon,
  ClockIcon,
  type LucideIcon,
  PackageIcon,
  UserPlusIcon,
  WalletIcon,
} from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { type ReactNode, useId, useState, useTransition } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Link, useRouter } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { type PendingKey, pendingOwners, type PendingView, SELLER_KEYS } from './pending';

/** Menünün hâli: Go yanıtından (`pendingView`) ya da okunamadı (`hata`). */
export type PendingMenuState = Exclude<PendingView, { kind: 'gizli' }> | { kind: 'hata' };

const SIMGE = {
  orders_awaiting_payment: WalletIcon,
  deliveries_to_confirm: ClipboardCheckIcon,
  deliveries_pending: PackageIcon,
  pipeline_due: CalendarClockIcon,
  membership_requests: UserPlusIcon,
  event_suggestions: CalendarPlusIcon,
  orders_to_deliver: PackageIcon,
  payout_account_missing: WalletIcon,
} satisfies Record<PendingKey, LucideIcon>;

const N = (chunks: ReactNode) => <strong className="font-semibold tabular-nums">{chunks}</strong>;

/**
 * Üst çubuktaki bekleyenler (WEB-167; koro-design v1.2 `bekleyenMenu`): saat simgesi, şirkette sepetin solunda; kulüpte
 * de aynı menü (WEB-197). Şirketin yapacağı
 * iş varsa köşede `--destructive` renginde dolu 8 px aciliyet noktası; yalnız satıcının teslimi bekleniyorsa sarı, içi
 * açık halka (E45, WEB-196). Ayrım yalnız renkte değil: biçim, tetikleyicinin adı ve satırdaki "Satıcının teslim etmesi
 * bekleniyor" da söyler. Tıklayınca açılır kutu (Radix `Popover`: Enter/Space
 * açar, Esc kapatır, odak içeri taşınır ve tetikleyiciye döner): başlık "Bekleyenler" + satırlar (simge, sayı,
 * bağlantı) ya da "Bekleyen işin yok.". Okunamadıysa ya da yanıt eksikse "yok" denmez: hata metni + Tekrar dene, ya
 * da "bir kısmı gösterilemedi" notu. Ekran okuyucu adı tetikleyicide ("Bekleyenler: 2 iş", "Bekleyenler: yalnız
 * satıcının teslimi bekleniyor"); nokta süstür.
 */
export function PendingMenu({
  state,
  hrefs,
}: {
  state: PendingMenuState;
  hrefs: Record<PendingKey, string>;
}) {
  const t = useTranslations('company.pending');
  const format = useFormatter();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const titleId = useId();
  const rows = state.kind === 'dolu' ? state.rows : [];
  const { own, seller } = pendingOwners(rows);
  const label =
    state.kind === 'dolu'
      ? own === 0
        ? t('label.sellerOnly')
        : t(seller ? 'label.both' : 'label.count', { count: own })
      : state.kind === 'bos'
        ? t('label.none')
        : state.kind === 'hata'
          ? t('label.error')
          : t('title');
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label} className="relative">
          <ClockIcon aria-hidden="true" />
          {rows.length > 0 ? (
            <span
              aria-hidden="true"
              data-testid="bekleyen-noktasi"
              data-sahip={own > 0 ? 'sirket' : 'satici'}
              className={cn(
                'absolute top-1 right-1 rounded-full ring-2 ring-background max-lg:top-2.5 max-lg:right-2.5',
                own > 0
                  ? 'size-2 bg-destructive'
                  : 'size-2.5 border-2 border-foreground bg-koro-limon',
              )}
            />
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={16}
        aria-labelledby={titleId}
        className="w-80 p-2"
      >
        <p
          id={titleId}
          className="m-0 px-2 pt-1 pb-2 text-[13px] leading-[18px] font-semibold text-muted-foreground"
        >
          {t('title')}
        </p>
        {rows.length > 0 ? (
          <ul className="m-0 flex list-none flex-col p-0">
            {rows.map((row) => {
              const Simge = SIMGE[row.key];
              const sayi = `${format.number(row.count)}${row.more ? '+' : ''}`;
              return (
                <li key={row.key}>
                  <Link
                    href={hrefs[row.key]}
                    onClick={() => setOpen(false)}
                    className="flex min-h-11 items-center gap-3 rounded-md px-2 py-2 text-sm text-foreground no-underline hover:bg-muted focus-visible:outline-3 focus-visible:outline-offset-[-3px] focus-visible:outline-ring lg:min-h-9"
                  >
                    <Simge aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                    <span className="flex flex-col">
                      <span>{t.rich(`rows.${row.key}`, { sayi, n: N })}</span>
                      {SELLER_KEYS.includes(row.key) ? (
                        <span className="text-[13px] leading-[18px] text-muted-foreground">
                          {t('waiting')}
                        </span>
                      ) : null}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : null}
        {state.kind === 'bos' ? (
          <p className="m-0 px-2 pb-2 text-sm text-muted-foreground">{t('empty')}</p>
        ) : null}
        {state.kind === 'eksik' || (state.kind === 'dolu' && state.eksik) ? (
          <p className="m-0 px-2 pt-1 pb-2 text-[13px] leading-[18px] text-muted-foreground">
            {t('partial')}
          </p>
        ) : null}
        {state.kind === 'hata' ? (
          <div role="alert" className="flex flex-col items-start gap-2 px-2 pb-2">
            <p className="m-0 flex items-center gap-2 text-sm">
              <CircleAlertIcon aria-hidden="true" className="size-4 shrink-0 text-destructive" />
              {t('error')}
            </p>
            <button
              type="button"
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              aria-disabled={refreshing || undefined}
              onClick={() => startTransition(() => router.refresh())}
            >
              {t('retry')}
            </button>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

/** Yükleniyor (kabuğun `Suspense` yedeği): aynı yerde, tıklanamaz saat simgesi; ekran okuyucuya "yükleniyor". */
export function PendingMenuLoading() {
  const t = useTranslations('company.pending');
  return (
    <span
      role="status"
      aria-label={t('label.loading')}
      className={cn(
        buttonVariants({ variant: 'ghost', size: 'icon-sm' }),
        'pointer-events-none text-muted-foreground opacity-60',
      )}
    >
      <ClockIcon aria-hidden="true" />
    </span>
  );
}
