'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { Amblem } from '@/components/koro/kulup-karti';
import { ikincilClassName } from '@/components/koro/panel/sayfa';
import { LoadMore } from '@/components/load-more';
import { displayText, shortDay } from '@/features/conversations/model';
import { STATUS_PARAM } from '@/features/org/list';
import { publicMediaUrl } from '@/features/public/media';
import { Link } from '@/i18n/navigation';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import type { ClubInquiryDTO } from '@/lib/api/generated/model';
import { cn } from '@/lib/utils';

import { inquiryApi, inquiryPaths, type InquirySurface, sideOf } from '../api';
import { counterpart, INQUIRY_PAGE_SIZE, type InquiryGroup } from '../model';
import { InquiryChip } from './inquiry-chip';

/**
 * Talep listesi (WEB-189): karşı kurumun logosu ve adı, konu, ilgili etkinlik, durum, son hareketin günü ve okunmamış
 * mesaj sayısı. Son hareket azalan (Go); devamı istemcide, imleç adrese girmez. Görünüm konuşma listesiyle aynı
 * (`ConversationList`). Açık olan talep zaten okunuyor: okunmamış rozeti çizilmez.
 */
export function InquiryList({
  surface,
  first,
  activeId,
  group,
  mediaOrigin,
}: {
  surface: InquirySurface;
  first: CursorPage<ClubInquiryDTO>;
  activeId?: string;
  /** Seçili süzgeç: devam sayfaları ve açılan talep de onu korur. */
  group?: InquiryGroup;
  mediaOrigin?: string;
}) {
  const t = useTranslations('clubInquiries');
  const format = useFormatter();
  const side = sideOf(surface);
  const paths = inquiryPaths(surface);
  const pages = useCursorPages(first, (cursor) =>
    inquiryApi(surface).list({
      limit: INQUIRY_PAGE_SIZE,
      cursor,
      ...(group ? { status_group: group } : {}),
    }),
  );
  return (
    <>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {pages.items.map((inquiry) => {
          const other = counterpart(inquiry, side);
          const active = inquiry.club_inquiry_id === activeId;
          return (
            <li key={inquiry.club_inquiry_id}>
              <Link
                href={{
                  pathname: paths.inquiry(inquiry.club_inquiry_id),
                  query: group ? { [STATUS_PARAM]: group } : {},
                }}
                // Talebi okumak onu "görüldü" ve okunmuş yapar (Go): bağlantı önden yüklenmez.
                prefetch={false}
                aria-current={active ? 'true' : undefined}
                className={cn(
                  'flex min-h-11 gap-3 rounded-2xl px-4 py-3 text-foreground no-underline ring-1 ring-border ring-inset hover:bg-muted focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  active && 'bg-muted ring-[1.5px] ring-primary',
                )}
              >
                <Amblem
                  name={other.name}
                  seed={other.org_id}
                  logoUrl={publicMediaUrl(other.logo_public_url, mediaOrigin)}
                  size="sm"
                />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex justify-between gap-2">
                    <span dir="auto" className="min-w-0 panel-govde font-bold break-words">
                      {other.name}
                    </span>
                    <time
                      dateTime={inquiry.last_activity_at}
                      className={cn(ikincilClassName, 'shrink-0')}
                    >
                      {shortDay(format, inquiry.last_activity_at)}
                    </time>
                  </span>
                  <span dir="auto" className="panel-govde font-semibold break-words">
                    {displayText(inquiry.subject)}
                  </span>
                  <span className={cn(ikincilClassName, 'break-words')}>
                    {t(`topics.${inquiry.topic}`)}
                    {inquiry.event ? (
                      <>
                        {' · '}
                        <span dir="auto">{displayText(inquiry.event.title)}</span>
                      </>
                    ) : null}
                  </span>
                  <span className="mt-1 flex flex-wrap items-center gap-2">
                    <InquiryChip inquiry={inquiry} side={side} />
                    {inquiry.unread_count > 0 && !active ? (
                      <span className="inline-block min-w-4.5 rounded-full bg-primary px-1.5 text-center text-[11px] leading-4.5 font-bold text-primary-foreground tabular-nums">
                        {inquiry.unread_count}
                        <span className="sr-only"> {t('list.unreadSr')}</span>
                      </span>
                    ) : null}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <LoadMore pages={pages} />
    </>
  );
}
