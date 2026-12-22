'use client';

import { ExternalLinkIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Badge } from '@/components/ui/badge';
import { formatImportedTime } from '@/features/imported-events/time';
import { safeSourceUrl } from '@/features/imported-events/view';
import { Link } from '@/i18n/navigation';
import type { AdminImportedEventDTO } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';
import { cn } from '@/lib/utils';

import { useEnumLabel } from '../../components/use-enum-label';
import {
  confidenceLevel,
  type EvidenceField,
  isMissing,
  REVIEW_PARAM,
  sourcePanelHref,
} from '../list';

/** Kanıtın göstermediği alan: sarı kenar + ekran okuyucuya "Kanıtta yok" (renk tek başına taşımaz). */
function Field({
  label,
  missing,
  children,
}: {
  label: string;
  missing: boolean;
  children: ReactNode;
}) {
  const t = useTranslations('admin.ingest.queue');
  return (
    <div className={cn('min-w-0', missing && 'border-s-4 border-warning ps-2')}>
      <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
      <dd className="m-0 break-words">
        {children}
        {missing ? <span className="sr-only"> ({t('missingNote')})</span> : null}
      </dd>
    </div>
  );
}

/**
 * Kuyruk panelinin içeriği (07 §4.6): yalnız karar verdiren bilgi. Çıkarılan alanlar (tarih/saat, yer, kulüp, kategori),
 * güven (sayı ve düzey), kuyruğa düşme nedenleri (Go `review_reasons`, insan diliyle), kanıt alıntısı ve kanıtın
 * göstermediği alanlar (`evidence_missing`: sarı kenar), kaynak ("Kaynağı aç ↗"). Kaynaktaki değişiklik (BE-250):
 * `source_changed` bekleyen kayıtta neyin denetleneceğini, `source_withdrawn` gizli kayıtta kaynağın geri
 * getirebileceğini söyler. Afiş: admin DTO'sunda görsel alanı yok (BE-238 afiş kopyası gelince eklenir).
 */
export function ReviewPanel({ event }: { event: AdminImportedEventDTO }) {
  const t = useTranslations('admin.ingest.queue');
  const tShared = useTranslations('importedEvents');
  const label = useEnumLabel();
  const format = useFormatter();
  const source = safeSourceUrl(event.source_url);
  const missing = (field: EvidenceField) => isMissing(event, field);
  const level = confidenceLevel(event.confidence);
  return (
    <article className="flex min-w-0 flex-col gap-4">
      <header className={cn('min-w-0', missing('title') && 'border-s-4 border-warning ps-2')}>
        <h2 id={`review-title-${event.id}`} className="my-0 text-xl leading-7 break-words">
          {event.title}
          {missing('title') ? <span className="sr-only"> ({t('missingNote')})</span> : null}
        </h2>
        <p className="m-0 text-sm text-muted-foreground">
          {[event.club?.name, event.source_host].filter(Boolean).join(' · ')}
        </p>
      </header>

      <dl className="m-0 grid gap-3 sm:grid-cols-2">
        <Field label={t('date')} missing={missing('starts_at') || missing('ends_at')}>
          <time dateTime={event.starts_at}>
            {formatImportedTime(format, {
              startsAt: event.starts_at,
              endsAt: event.ends_at,
              allDay: event.all_day,
            })}
          </time>
        </Field>
        {event.location_text ? (
          <Field label={t('place')} missing={missing('location_text')}>
            {event.location_text}
          </Field>
        ) : null}
        {event.club ? (
          <Field label={t('club')} missing={false}>
            {event.club.name}
          </Field>
        ) : null}
        <Field label={t('category')} missing={false}>
          {label('events.categories', event.category)}
        </Field>
        <Field label={t('confidence')} missing={false}>
          <span className="tabular-nums">
            {t('confidenceValue', {
              value: format.number(event.confidence, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              }),
              level: t(`levels.${level}`),
            })}
          </span>
        </Field>
      </dl>

      {event.review_reasons.length > 0 ? (
        <div>
          <h3 className="mt-0 mb-1 text-xs font-semibold text-muted-foreground">{t('reasons')}</h3>
          <ul className="m-0 flex list-none flex-wrap gap-1 p-0">
            {event.review_reasons.map((reason) => (
              <li key={reason}>
                <Badge variant="warning" className="whitespace-normal">
                  {label('admin.ingest.queue.reviewReasons', reason)}
                </Badge>
              </li>
            ))}
          </ul>
          {event.status === 'pending_review' && event.review_reasons.includes('source_changed') ? (
            <p className="mt-2 mb-0 text-sm">{t('sourceChangedNote')}</p>
          ) : null}
          {event.review_reasons.includes('club_unreviewed') ? (
            <Link
              href={{ pathname: ADMIN_PATHS.importedClubs, query: { [REVIEW_PARAM]: '1' } }}
              className="mt-1 inline-block text-sm"
            >
              {t('reviewClubs')}
            </Link>
          ) : null}
        </div>
      ) : null}

      {event.reject_reason ? (
        <p className="m-0 text-sm">
          {t('rejectedBecause', {
            reason: label('admin.ingest.queue.rejectReasons', event.reject_reason),
          })}
        </p>
      ) : null}
      {event.hidden_reason ? (
        <p className="m-0 text-sm">
          {t('hiddenBecause', { reason: label('admin.ingest.hiddenReasons', event.hidden_reason) })}
          {event.hidden_reason === 'source_withdrawn' ? <> {t('sourceWithdrawnNote')}</> : null}
        </p>
      ) : null}

      <div>
        <h3 className="mt-0 mb-1 text-xs font-semibold text-muted-foreground">{t('evidence')}</h3>
        <blockquote className="m-0 border-s-4 ps-3 text-sm break-words">
          {event.evidence}
        </blockquote>
        {event.evidence_missing.length > 0 ? (
          <p className="mt-1 mb-0 text-sm font-medium">
            {t('evidenceMissing', {
              fields: event.evidence_missing.map((f) => t(`fields.${f}`)).join(', '),
            })}
          </p>
        ) : null}
        <p className="mt-2 mb-0 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {source ? (
            <a href={source} target="_blank" rel="nofollow noopener noreferrer">
              {t('source')}
              <ExternalLinkIcon aria-hidden="true" className="ms-1 inline size-3.5" />
              <span className="sr-only"> {t('sourceNewTab', { host: event.source_host })}</span>
            </a>
          ) : (
            <span className="wrap-anywhere text-muted-foreground">
              {tShared('source')}: {event.source_host}
            </span>
          )}
          {event.source_id ? (
            <Link href={sourcePanelHref(event.source_id)}>{t('sourceRecord')}</Link>
          ) : null}
        </p>
      </div>
    </article>
  );
}
