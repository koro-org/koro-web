import { getLocale, getTranslations } from 'next-intl/server';
import { Fragment } from 'react';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import { Notice } from '@/components/ui/notice';
import { EventTime } from '@/features/events/components/event-time';
import { eventPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import type { EventFormDTO, RegistrationSelfDTO } from '@/lib/api/generated/model';
import { myTicketPath } from '@/lib/routes';

import { answerLabels, type AnswerRow, answerRows, consentRows } from '../answers';
import { CancelRegistrationForm } from './cancel-registration-form';

/** İptal ya da geri çekme yapılabilecek durumlar (son karar Go'da: süre, etkinlik durumu). */
const CANCELLABLE: readonly RegistrationSelfDTO['status'][] = [
  'pending',
  'confirmed',
  'waitlisted',
];

/**
 * Kayıt ayrıntısı: etkinlik, durum, zaman çizelgesi, yanıtlar (özel nitelikli yanıtlar yalnız sahibine), iptal. Yanıt
 * etiketleri yanıtlanan form sürümünden (`answered_form`), yoksa güncel formdan (`form`); rıza başlıkları güncel formdan.
 */
export async function RegistrationDetail({
  registration: r,
  form,
}: {
  registration: RegistrationSelfDTO;
  form: EventFormDTO | null;
}) {
  const t = await getTranslations('myEvents');
  const locale = await getLocale();
  const labels = answerLabels(r.answered_form, form);
  const answers = answerRows(labels, r.answers, locale);
  const sensitive = answerRows(labels, r.answers_sensitive, locale);
  const consents = consentRows(form, r.consent_snapshot);
  const times = [
    ['createdAt', r.created_at],
    ['confirmedAt', r.confirmed_at],
    ['waitlistedAt', r.waitlisted_at],
    ['cancelledAt', r.cancelled_at],
  ] as const;
  return (
    <article>
      <header className="mb-6">
        <h1>{r.event.title}</h1>
        <p className="text-muted-foreground">
          <EventTime value={r.event.starts_at} timeZone={r.event.display_timezone} />
          {r.event.location_name ? ` · ${r.event.location_name}` : null}
        </p>
        <p>
          <Link href={eventPath(r.event.event_id, r.event.slug)}>{t('eventLink')}</Link>
        </p>
      </header>
      {r.event.status === 'cancelled' ? (
        <Notice role="status" variant="destructive" className="mb-4">
          {t('eventCancelled')}
        </Notice>
      ) : null}

      <SectionCard aria-labelledby="registration-status">
        <h2 id="registration-status">{t('statusTitle')}</h2>
        <DescriptionList>
          <dt>{t('statusLabel')}</dt>
          <dd>
            <Badge variant={statusBadgeVariant(r.status)}>{t(`statuses.${r.status}`)}</Badge>
          </dd>
          {r.status === 'waitlisted' && r.waitlist_position !== null ? (
            <>
              <dt>{t('waitlistTitle')}</dt>
              <dd>{t('waitlistPosition', { position: r.waitlist_position })}</dd>
            </>
          ) : null}
          {times.map(([key, value]) =>
            value ? (
              <Fragment key={key}>
                <dt>{t(`times.${key}`)}</dt>
                <dd>
                  <EventTime value={value} />
                </dd>
              </Fragment>
            ) : null,
          )}
        </DescriptionList>
        {r.ticket_available ? (
          <p>
            <Link href={myTicketPath(r.registration_id)} className={buttonVariants()}>
              {t('ticketLink')}
            </Link>
          </p>
        ) : null}
      </SectionCard>

      <Answers title={t('answersTitle')} id="registration-answers" rows={answers} />
      <Answers title={t('sensitiveTitle')} id="registration-sensitive" rows={sensitive} />
      <Answers title={t('consentsTitle')} id="registration-consents" rows={consents} />

      {CANCELLABLE.includes(r.status) && r.event.status === 'published' ? (
        <CancelRegistrationForm registrationId={r.registration_id} />
      ) : null}
    </article>
  );
}

async function Answers({ title, id, rows }: { title: string; id: string; rows: AnswerRow[] }) {
  if (rows.length === 0) return null;
  const t = await getTranslations('myEvents');
  return (
    <SectionCard aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <DescriptionList className="mb-0">
        {rows.map((row) => (
          <div key={row.key}>
            <dt>{row.label}</dt>
            <dd>
              {row.value.kind === 'bool' ? t(row.value.value ? 'yes' : 'no') : row.value.text}
            </dd>
          </div>
        ))}
      </DescriptionList>
    </SectionCard>
  );
}
