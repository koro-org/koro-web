'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useState } from 'react';

import { YanPanel } from '@/components/koro/panel/yan-panel';
import { buttonVariants } from '@/components/ui/button';
import { SheetClose } from '@/components/ui/sheet';
import { usePathname, useRouter } from '@/i18n/navigation';
import { DISPATCH_PARAM } from '@/lib/routes';

/**
 * Gönderim çekmecesi (WEB-196, E41; `YanPanel`): adreste `?gonderim=<id>` oldukça açık, içerik sunucudan. Açan bağlantı
 * geçmişe yeni giriş yazar, bu yüzden geri tuşu çekmeceyi kapatır, ileri tuşu yeniden açar. Kapat, Esc ve dışarı
 * tıklama da önceki giriş çekmecesiz aynı sayfaysa geri gider (geçmişte ikinci bir liste girişi kalmaz); adres
 * doğrudan açıldıysa parametreyi yerinde düşürür. Kapanınca odak açan bağlantıya (`data-gonderim`) döner.
 */
export function DispatchDrawer({
  dispatchId,
  title,
  description,
  actions,
  children,
}: {
  dispatchId: string;
  title: string;
  description?: string;
  actions: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslations('outreach.detail');
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(true);

  useEffect(
    () => () => {
      requestAnimationFrame(() => {
        [...document.querySelectorAll<HTMLElement>(`[data-gonderim="${dispatchId}"]`)]
          .find((link) => link.offsetParent !== null)
          ?.focus({ preventScroll: true });
      });
    },
    [dispatchId],
  );

  const close = () => {
    setOpen(false);
    const closed = new URL(window.location.href);
    closed.searchParams.delete(DISPATCH_PARAM);
    if (previousUrl() === closed.href) router.back();
    else router.replace(`${pathname}${closed.search}`, { scroll: false });
  };

  return (
    <YanPanel
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
      }}
      title={title}
      description={description}
      footer={
        <>
          <SheetClose asChild>
            <button
              type="button"
              autoFocus
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              {t('kapat')}
            </button>
          </SheetClose>
          {actions}
        </>
      }
    >
      {children}
    </YanPanel>
  );
}

/** Geçmişte bir önceki girişin adresi (Navigation API; olmayan tarayıcıda bilinmez). */
function previousUrl(): string | null | undefined {
  const nav = window.navigation;
  return nav?.currentEntry ? nav.entries()[nav.currentEntry.index - 1]?.url : undefined;
}
