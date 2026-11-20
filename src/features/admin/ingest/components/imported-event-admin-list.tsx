'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { ActionButton } from '@/components/actions/action-button';
import { LoadMore } from '@/components/load-more';
import { Badge } from '@/components/ui/badge';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { formatImportedTime } from '@/features/imported-events/time';
import { safeSourceUrl } from '@/features/imported-events/view';
import { Link, useRouter } from '@/i18n/navigation';
import {
  adminDeleteImportedEvent,
  adminListImportedEvents,
  adminSetImportedEventStatus,
} from '@/lib/api/generated/endpoints/ingest/ingest';
import type {
  AdminImportedEventDTO,
  AdminImportedEventList,
  AdminListImportedEventsParams,
} from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { ADMIN_PATHS } from '@/lib/routes';

import { DateTime } from '../../components/date-time';
import { useEnumLabel } from '../../components/use-enum-label';
import { ADMIN_PAGE_SIZE } from '../../list';

/**
 * Toplanan etkinlikler (`adminListImportedEvents`, her durum; pad). Kaldırma isteğiyle gizlenen kayıt
 * (`hidden_reason=removal_request`) "gizli" süzgecinde bekler: geri aç (`status: imported`) ya da sil
 * (`adminDeleteImportedEvent`, geri alınamaz → onay). Yayındaki kaydı gizle (`status: hidden`). Kanıt alıntısı ve güven
 * puanı inceleme için; taslağa çevrilmiş kaydın etkinliği kulübün yönetim sayfasından açılır.
 */
export function ImportedEventAdminList({
  params,
  first,
}: {
  params: AdminListImportedEventsParams;
  first: AdminImportedEventList;
}) {
  const t = useTranslations('admin.ingest.events');
  const router = useRouter();
  const pages = useCursorPages<AdminImportedEventDTO>(first, (cursor) =>
    adminListImportedEvents({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
  );
  if (pages.items.length === 0) return <EmptyState title={t('empty')} />;
  return (
    <>
      <CardList>
        {pages.items.map((e) => (
          <CardListItem key={e.id}>
            <ImportedEventRow event={e} onChanged={() => router.refresh()} />
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}

function ImportedEventRow({
  event: e,
  onChanged,
}: {
  event: AdminImportedEventDTO;
  onChanged: () => void;
}) {
  const t = useTranslations('admin.ingest.events');
  const tShared = useTranslations('importedEvents');
  const label = useEnumLabel();
  const format = useFormatter();
  const source = safeSourceUrl(e.source_url);
  const setStatus = (status: 'hidden' | 'imported') => async () =>
    okData(await adminSetImportedEventStatus(e.id, { status }));
  return (
    <article className="flex min-w-0 flex-col gap-1" aria-labelledby={`admin-imported-${e.id}`}>
      <h2 id={`admin-imported-${e.id}`} className="my-0 text-base">
        {e.title}
      </h2>
      <p className="m-0 flex flex-wrap items-center gap-1 text-sm">
        <Badge variant={e.status === 'hidden' ? 'warning' : 'outline'}>
          {label('admin.ingest.statuses', e.status)}
        </Badge>
        {e.hidden_reason ? (
          <Badge variant="warning">{label('admin.ingest.hiddenReasons', e.hidden_reason)}</Badge>
        ) : null}
      </p>
      <p className="m-0 text-sm">
        <time dateTime={e.starts_at}>
          {formatImportedTime(format, {
            startsAt: e.starts_at,
            endsAt: e.ends_at,
            allDay: e.all_day,
          })}
        </time>
        {e.location_text ? ` · ${e.location_text}` : null}
        {e.club ? ` · ${e.club.name}` : null}
      </p>
      <p className="m-0 text-sm text-muted-foreground">
        <span className="break-all">{e.source_host}</span>
        {' · '}
        {t('confidence', { value: e.confidence })}
        {' · '}
        {t('expires')} <DateTime iso={e.expires_at} date />
      </p>
      <blockquote className="m-0 border-s-4 ps-3 text-sm break-words">{e.evidence}</blockquote>
      <p className="m-0 flex flex-wrap gap-x-4 text-sm">
        {source ? (
          <a href={source} target="_blank" rel="nofollow noopener noreferrer">
            {tShared('source')}
            <span className="sr-only"> {tShared('newTab', { host: e.source_host })}</span>
          </a>
        ) : null}
        {e.source_id ? (
          <Link href={ADMIN_PATHS.ingestSource(e.source_id)}>{t('sourceLink')}</Link>
        ) : null}
      </p>
      <div className="flex flex-wrap gap-2">
        {e.status === 'imported' ? (
          <ActionButton run={setStatus('hidden')} onDone={onChanged}>
            {t('hide')}
          </ActionButton>
        ) : null}
        {e.status === 'hidden' ? (
          <ActionButton run={setStatus('imported')} onDone={onChanged}>
            {t('restore')}
          </ActionButton>
        ) : null}
        <ActionButton
          run={async () => okData(await adminDeleteImportedEvent(e.id))}
          confirm={t('deleteConfirm')}
          onDone={onChanged}
        >
          {t('delete')}
        </ActionButton>
      </div>
    </article>
  );
}
