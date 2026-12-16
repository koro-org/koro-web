'use client';

import { BellOffIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef } from 'react';

import { LoadMore } from '@/components/load-more';
import { ikincilClassName } from '@/components/koro/panel/sayfa';
import { Link, useRouter } from '@/i18n/navigation';
import type { ConversationDTO, ListMyConversationsParams } from '@/lib/api/generated/model';
import { useCursorPages, type CursorPage } from '@/lib/api/cursor-pages';
import { cn } from '@/lib/utils';

import { conversationApi, conversationHref, type ConversationSurface } from '../api';
import { CONVERSATION_PAGE_SIZE, displayText, studentName } from '../model';
import { useConversationLive, usePageVisible } from '../use-live';

/** Arka arkaya gelen sinyaller tek yenilemede birleşir. */
const REFRESH_DELAY_MS = 500;

/**
 * Konuşma listesi (`listMyConversations` / `listOrgConversations`; WEB-047): son etkinlik azalan, durum süzgeci,
 * okunmamış sayısı, sessize alma, son mesajın kısa önizlemesi (düz metin, yön karakterleri etkisiz), talebin konusu
 * (`subject`, BE-162b). Öğrenci şirketin adını görür; şirket görünümünde Go'nun `student_name`'i (yalnız şirket
 * öğrenciyi düzey 3'te görürken), yoksa "Öğrenci". Devamı istemcide ham istekle (imleç adrese girmez). Gerçek zamanlı
 * sinyal (WEB-056) gelince sayfa verisi yenilenir (`router.refresh()`: ilk sayfa + okunmamış sayaçları; eklenmiş
 * sayfalar sıfırlanır, yeni mesajlı konuşma zaten başa gelir). Görünüm koro-design panel `mesajlar.html` sol listesi
 * (`p4-konular`; WEB-114): ad + tarih, konu, son mesaj, okunmamış rozeti, "Sessiz"; seçili konuşma vurgulu.
 */
export function ConversationList({
  surface,
  filter,
  first,
  activeId,
}: {
  /** Ekrandaki konuşma (seçili satır, `aria-current`). */
  activeId?: string;
  surface: ConversationSurface;
  filter: Pick<ListMyConversationsParams, 'status'>;
  first: CursorPage<ConversationDTO>;
}) {
  const t = useTranslations('conversations');
  const format = useFormatter();
  const api = useMemo(() => conversationApi(surface), [surface]);
  const router = useRouter();
  const pending = useRef<number>(undefined);
  const scheduleRefresh = () => {
    window.clearTimeout(pending.current);
    pending.current = window.setTimeout(() => router.refresh(), REFRESH_DELAY_MS);
  };
  useConversationLive(surface, usePageVisible(), {
    onSignal: scheduleRefresh,
    onReconnect: scheduleRefresh,
  });
  useEffect(() => {
    const timer = pending;
    return () => window.clearTimeout(timer.current);
  }, []);
  const pages = useCursorPages(first, (cursor) =>
    api
      .list({ ...filter, limit: CONVERSATION_PAGE_SIZE, cursor })
      .then((data) => ({ status: 200, data })),
  );
  if (pages.items.length === 0) {
    return <p className={ikincilClassName}>{t('list.empty')}</p>;
  }
  // Prototip "Çar 2 Ara": gün adı önce.
  const day = (iso: string) =>
    `${format.dateTime(new Date(iso), { weekday: 'short' })} ${format.dateTime(new Date(iso), { day: 'numeric', month: 'short' })}`;
  return (
    <>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {pages.items.map((c) => {
          const title = c.company ? c.company.name : (studentName(c) ?? t('list.student'));
          const active = c.conversation_id === activeId;
          return (
            <li key={c.conversation_id}>
              <Link
                href={conversationHref(surface, c.conversation_id)}
                aria-current={active ? 'true' : undefined}
                className={cn(
                  'flex min-h-11 flex-col gap-0.5 rounded-2xl px-4 py-3 text-foreground no-underline ring-1 ring-border ring-inset hover:bg-muted focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  active && 'bg-muted ring-[1.5px] ring-primary',
                )}
              >
                <span className="flex justify-between gap-2">
                  <span dir="auto" className="panel-govde font-bold">
                    {title}
                  </span>
                  <time dateTime={c.last_activity_at} className={ikincilClassName}>
                    {day(c.last_activity_at)}
                  </time>
                </span>
                {c.subject ? (
                  <span dir="auto" className="panel-govde font-semibold break-words">
                    {displayText(c.subject)}
                  </span>
                ) : null}
                <span className="truncate panel-govde-kucuk text-muted-foreground">
                  {c.last_message ? (
                    <>
                      {c.last_message.mine ? `${t('list.you')} ` : null}
                      <span dir="auto">{displayText(c.last_message.text)}</span>
                    </>
                  ) : (
                    t('list.noMessages')
                  )}
                </span>
                {c.unread_count > 0 || c.muted ? (
                  <span className="flex items-center gap-3">
                    {c.unread_count > 0 ? (
                      <span className="inline-block min-w-4.5 rounded-full bg-primary px-1.5 text-center text-[11px] leading-4.5 font-bold text-primary-foreground tabular-nums">
                        {c.unread_count}
                        <span className="sr-only"> {t('list.unreadSr')}</span>
                      </span>
                    ) : null}
                    {c.muted ? (
                      <span className={cn(ikincilClassName, 'inline-flex items-center gap-1')}>
                        <BellOffIcon aria-hidden="true" className="size-3.5" />
                        {t('list.muted')}
                      </span>
                    ) : null}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
      <LoadMore pages={pages} />
    </>
  );
}
