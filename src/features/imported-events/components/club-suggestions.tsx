'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { ActionButton } from '@/components/actions/action-button';
import { Badge } from '@/components/ui/badge';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadMore } from '@/components/load-more';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { useRouter } from '@/i18n/navigation';
import {
  listClubImportedEvents,
  promoteImportedEvent,
  rejectImportedEvent,
} from '@/lib/api/generated/endpoints/ingest/ingest';
import type {
  ImportedEventSuggestionDTO,
  ImportedEventSuggestionList,
} from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { orgPanelPaths } from '@/lib/routes';

import { formatImportedTime } from '../time';
import { safeSourceUrl } from '../view';

const EXTERNAL = 'font-medium text-primary underline underline-offset-2';

/**
 * Kulüp paneli "Etkinlik önerileri" (WEB-092; `listClubImportedEvents`, 03 §5.25 `ingest.suggestion.*`: kulüp
 * yöneticisi). Kulübün resmî sayfalarından toplanan yaklaşan etkinlikler, okundukları alıntıyla (`evidence`;
 * kişi adı/iletişim Go'da maskelenmiş). "Taslağa çevir" (`promoteImportedEvent`, 201) olağan bir taslak etkinlik açar
 * ve düzenleyicisine götürür (kayıt/kapasite ayarları kulübün); "Reddet" (`rejectImportedEvent`, 204) öneriyi kaldırır.
 * Panel kuralı: önbellek yok, devam sayfaları ham istekle (`useCursorPages`).
 */
export function ClubSuggestions({
  orgId,
  first,
}: {
  orgId: string;
  first: ImportedEventSuggestionList;
}) {
  const t = useTranslations('importedEvents.suggestions');
  const router = useRouter();
  const pages = useCursorPages<ImportedEventSuggestionDTO>(first, (cursor) =>
    listClubImportedEvents(orgId, { limit: ORG_PAGE_SIZE, cursor }),
  );
  if (pages.items.length === 0) {
    return <EmptyState title={t('empty')} description={t('emptyDescription')} />;
  }
  return (
    <>
      <CardList>
        {pages.items.map((item) => (
          <CardListItem key={item.id}>
            <Suggestion
              item={item}
              onPromote={async () => {
                const done = okData(await promoteImportedEvent(orgId, item.id));
                return done.event_id;
              }}
              onPromoted={(eventId) =>
                router.push(orgPanelPaths('club', orgId).event(eventId).home)
              }
              onReject={async () => okData(await rejectImportedEvent(orgId, item.id))}
              onRejected={() => router.refresh()}
            />
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}

function Suggestion({
  item,
  onPromote,
  onPromoted,
  onReject,
  onRejected,
}: {
  item: ImportedEventSuggestionDTO;
  onPromote: () => Promise<string>;
  onPromoted: (eventId: string) => void;
  onReject: () => Promise<unknown>;
  onRejected: () => void;
}) {
  const t = useTranslations('importedEvents');
  const tCategories = useTranslations('events.categories');
  const format = useFormatter();
  const source = safeSourceUrl(item.source_url);
  const category = tCategories.has(item.category) ? tCategories(item.category) : item.category;
  return (
    <article className="flex min-w-0 flex-col gap-2" aria-labelledby={`suggestion-${item.id}`}>
      <p className="m-0">
        <Badge variant="outline" className="max-w-full whitespace-normal wrap-anywhere">
          {t('label', { host: item.source_host })}
        </Badge>
      </p>
      <h2 id={`suggestion-${item.id}`} className="my-0 text-lg">
        {item.title}
      </h2>
      <p className="m-0 text-sm font-medium">
        <time dateTime={item.starts_at}>
          {formatImportedTime(format, {
            startsAt: item.starts_at,
            endsAt: item.ends_at,
            allDay: item.all_day,
          })}
        </time>
      </p>
      <p className="m-0 text-sm text-muted-foreground">
        {item.location_text ? `${item.location_text} · ` : null}
        {category}
      </p>
      <figure className="m-0">
        <blockquote className="m-0 border-s-4 ps-3 text-sm break-words">{item.evidence}</blockquote>
        <figcaption className="text-xs text-muted-foreground">
          {t('suggestions.evidence', { host: item.source_host })}
        </figcaption>
      </figure>
      {source ? (
        <p className="m-0 text-sm">
          <a href={source} target="_blank" rel="nofollow noopener noreferrer" className={EXTERNAL}>
            {t('source')}
            <span className="sr-only"> {t('newTab', { host: item.source_host })}</span>
          </a>
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <ActionButton run={onPromote} onDone={onPromoted}>
          {t('suggestions.promote')}
        </ActionButton>
        <ActionButton run={onReject} confirm={t('suggestions.rejectConfirm')} onDone={onRejected}>
          {t('suggestions.reject')}
        </ActionButton>
      </div>
      <p className="m-0 text-xs text-muted-foreground">{t('suggestions.promoteHint')}</p>
    </article>
  );
}
