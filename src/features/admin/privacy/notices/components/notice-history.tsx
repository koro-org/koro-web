'use client';

import { useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { Link } from '@/i18n/navigation';
import { adminListNotices } from '@/lib/api/generated/endpoints/consent/consent';
import type { AdminListNoticesParams, NoticeSummaryDTO } from '@/lib/api/generated/model';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { ADMIN_PATHS } from '@/lib/routes';

import { DateTime } from '../../../components/date-time';
import { ADMIN_PAGE_SIZE } from '../../../list';

/**
 * Bütün metin sürümleri: taslak, yürürlükte, emekli (`adminListNotices`, yalnız DPO; yeniden eskiye, imleçli; BE-129).
 * Satır metinsiz özettir (`NoticeSummaryDTO`); metin sürüm sayfasında okunur. İlk sayfa önbelleksiz sunucu okumasından,
 * devamı `useCursorPages` (imleç adrese girmez).
 */
export function NoticeHistory({
  params,
  first,
}: {
  params: AdminListNoticesParams;
  first: CursorPage<NoticeSummaryDTO>;
}) {
  const t = useTranslations('admin.privacy.notices');
  const pages = useCursorPages<NoticeSummaryDTO>(first, (cursor) =>
    adminListNotices({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
  );
  if (pages.items.length === 0) return <EmptyState title={t('historyEmpty')} />;
  return (
    <>
      <CardList>
        {pages.items.map((n) => (
          <CardListItem key={n.notice_version_id}>
            <p>
              <Link href={ADMIN_PATHS.notice(n.notice_version_id)}>{n.title}</Link>
              {' · '}
              {t(`statuses.${n.status}`)}
              {' · '}
              {t(`kinds.${n.kind}`)}
              {n.purpose_code ? (
                <>
                  {' · '}
                  <code>{n.purpose_code}</code>
                </>
              ) : null}
              {' · '}
              {t(`audiences.${n.audience}`)}
              {' · '}
              {t(`locales.${n.locale}`)}
              {' · '}
              {t('versionShort', { version: n.version })}
              {' · '}
              <DateTime iso={n.published_at ?? n.created_at} date />
            </p>
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}
