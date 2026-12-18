'use client';

import { useTranslations } from 'next-intl';

import { siteTabListClassName, siteTabTriggerClassName } from '@/components/ui/tab-styles';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { KoroDurum } from '@/features/me/components/site-page';
import { Link, usePathname } from '@/i18n/navigation';
import { MESSAGES_PATH, PRIVACY_SETTINGS_PATH } from '@/lib/routes';
import { cn } from '@/lib/utils';

import type { InboxRow } from '../inbox';

/**
 * Gelen kutusu görünümü (koro-design B20 `koro-gelen`, WEB-111): "Bekleyen" (sayaçlı) ve "Tümü" sekmeleri; bekleyen
 * talep yoksa "Tümü" seçili açılır. Satırın tamamı bağlantı; açık olan satır `aria-current="page"` + seçili zemin,
 * okunmamışta mor nokta + ekran okuyucuya "Okunmamış:". Durum rozeti sözcükle.
 */
export function InboxView({ pending, all }: { pending: InboxRow[]; all: InboxRow[] }) {
  const t = useTranslations('messages');
  const pathname = usePathname();
  // Mesajlar sayfasında başlık (h1) düzende; konuşma açıkken kutunun başlığı h2.
  const heading =
    pathname === MESSAGES_PATH ? null : (
      <h2 className="my-0 pb-4 text-[22px] leading-7 font-bold tracking-[-0.015em]">
        {t('title')}
      </h2>
    );
  if (all.length === 0) {
    return (
      <div>
        {heading}
        <div className="flex flex-col items-start gap-3 rounded-koro-kart bg-muted p-6">
          <p className="m-0 text-xl font-bold tracking-[-0.015em]">{t('empty')}</p>
          <p className="m-0">
            <Link href={PRIVACY_SETTINGS_PATH}>{t('inbox.privacyLink')}</Link>
          </p>
        </div>
      </div>
    );
  }
  const list = (rows: InboxRow[], empty: string) =>
    rows.length > 0 ? (
      <ul className="m-0 list-none p-0">
        {rows.map((row) => {
          const current = pathname === row.href;
          return (
            <li key={row.key}>
              <Link
                href={row.href}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'flex min-h-19 items-center gap-3 border-t-[1.5px] px-2 py-3 text-foreground max-[479px]:flex-wrap no-underline hover:bg-secondary focus-visible:outline-3 focus-visible:outline-ring',
                  current && 'bg-secili-zemin',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn('size-2.5 shrink-0 rounded-full', row.unread && 'bg-koro-mor')}
                />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className={cn('break-words', row.unread ? 'font-bold' : 'font-semibold')}>
                    {row.unread ? <span className="sr-only">{t('inbox.unreadPrefix')}</span> : null}
                    <span dir="auto">{row.company}</span>
                  </span>
                  {row.subject ? (
                    <span dir="auto" className="text-[15px] break-words">
                      {row.subject}
                    </span>
                  ) : null}
                  <span
                    dir="auto"
                    className="line-clamp-2 text-sm break-words text-muted-foreground"
                  >
                    {row.detail}
                  </span>
                </span>
                <KoroDurum tur={row.status.tone} className="shrink-0 max-[479px]:ml-[22px]">
                  {row.status.label}
                </KoroDurum>
              </Link>
            </li>
          );
        })}
      </ul>
    ) : (
      <p className="py-6 text-muted-foreground">{empty}</p>
    );
  return (
    <div>
      {heading}
      {/* Liste şeridin hemen altında başlar (ilk satırın çizgisi). */}
      <Tabs defaultValue={pending.length > 0 ? 'bekleyen' : 'tumu'} className="gap-0">
        <TabsList aria-label={t('inbox.label')} className={cn(siteTabListClassName, 'gap-8')}>
          <TabsTrigger value="bekleyen" className={siteTabTriggerClassName}>
            {t('inbox.pending')}
            {pending.length > 0 ? (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-koro-mor px-[5px] text-xs leading-[17px] font-bold text-koro-mor-ustu tabular-nums">
                {pending.length}
              </span>
            ) : null}
          </TabsTrigger>
          <TabsTrigger value="tumu" className={siteTabTriggerClassName}>
            {t('inbox.all')}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="bekleyen">{list(pending, t('inbox.pendingEmpty'))}</TabsContent>
        <TabsContent value="tumu">{list(all, t('inbox.allEmpty'))}</TabsContent>
      </Tabs>
    </div>
  );
}
