'use client';

import { useTranslations } from 'next-intl';

import { ActionButton } from '@/components/actions/action-button';
import { LoadMore } from '@/components/load-more';
import { Badge } from '@/components/ui/badge';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { Link, useRouter } from '@/i18n/navigation';
import {
  adminListImportedClubs,
  adminMarkImportedClubReviewed,
} from '@/lib/api/generated/endpoints/ingest/ingest';
import type {
  AdminListImportedClubsParams,
  ImportedClubDTO,
  ImportedClubList,
} from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { ADMIN_PATHS } from '@/lib/routes';

import { DateTime } from '../../components/date-time';
import { ADMIN_PAGE_SIZE } from '../../list';

/**
 * Resmî listelerden gelen kulüpler (`adminListImportedClubs`; pad). Kategori incelemesi bekleyen kulüp
 * (`needs_review`: hassas kategori asla otomatik değil, ya da listenin etiketi bilinmiyor → `other`) kuruluş yönetim
 * sayfasında directory uçlarıyla düzeltilir (kategori `updateClub`, hassaslık `adminSetClubSensitivity`), sonra burada
 * "kategori incelendi" (`adminMarkImportedClubReviewed`, 204). Grup e-postası yalnız üniversite alan adındaki adres.
 */
export function ImportedClubList({
  params,
  first,
}: {
  params: AdminListImportedClubsParams;
  first: ImportedClubList;
}) {
  const t = useTranslations('admin.ingest.clubs');
  const router = useRouter();
  const pages = useCursorPages<ImportedClubDTO>(first, (cursor) =>
    adminListImportedClubs({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
  );
  if (pages.items.length === 0) return <EmptyState title={t('empty')} />;
  return (
    <>
      <CardList>
        {pages.items.map((c) => (
          <CardListItem key={c.club_id}>
            <p className="m-0">
              <Link href={ADMIN_PATHS.org(c.club_id)}>{c.name}</Link>
              {c.source_category ? ` · ${t('sourceCategory', { label: c.source_category })}` : null}
            </p>
            <p className="m-0 flex flex-wrap gap-1">
              {c.needs_review ? <Badge variant="warning">{t('needsReview')}</Badge> : null}
              {c.missing_since ? (
                <Badge variant="outline">
                  {t('missingSince')} <DateTime iso={c.missing_since} date />
                </Badge>
              ) : null}
            </p>
            <p className="m-0 text-sm text-muted-foreground">
              {t('firstSeen')} <DateTime iso={c.first_seen_at} date />
              {' · '}
              {t('lastSeen')} <DateTime iso={c.last_seen_at} date />
              {c.contact_email ? (
                <>
                  {' · '}
                  <span className="wrap-anywhere">{c.contact_email}</span>
                </>
              ) : null}
            </p>
            {c.needs_review ? (
              <>
                <p className="m-0 text-sm">{t('fixHint')}</p>
                <ActionButton
                  run={async () => okData(await adminMarkImportedClubReviewed(c.club_id))}
                  onDone={() => router.refresh()}
                >
                  {t('markReviewed')}
                </ActionButton>
              </>
            ) : null}
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}
