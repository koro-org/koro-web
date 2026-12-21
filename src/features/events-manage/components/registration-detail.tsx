import { getLocale, getTranslations } from 'next-intl/server';
import { Fragment } from 'react';

import { PanelBaslik } from '@/components/koro/panel/panel-p2';
import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import { EventTime } from '@/features/events/components/event-time';
import { type AnswerRow, answerRows, consentRows } from '@/features/my-events/answers';
import type { EventFormDTO, RegistrationOrgDTO } from '@/lib/api/generated/model';

/**
 * Org gözünden kayıt ayrıntısı (`getEventRegistration`; WEB-010). Sunucuda, önbelleksiz çizilir; hiçbir parçası
 * istemci bileşenine ya da sorgu önbelleğine verilmez. Özel nitelikli yanıtlar (`answers_sensitive`) **yalnız Go
 * döndürürse** ayrı bölümde gösterilir (düzenleyicinin yöneticilerine; her okuma Go'da denetim kaydına yazılır, Go
 * hassas etkinlikte çözmez). Yanıt etiketleri etkinliğin güncel formundan (yoksa anahtarla). Karar notu öğrenciye
 * hiç gösterilmez.
 */
export async function OrgRegistrationDetail({
  registration: r,
  form,
}: {
  registration: RegistrationOrgDTO;
  form: EventFormDTO | null;
}) {
  const t = await getTranslations('eventsManage.registration');
  const tStatus = await getTranslations('myEvents.statuses');
  const locale = await getLocale();
  const answers = answerRows(form, r.answers, locale);
  const sensitive = answerRows(form, r.answers_sensitive, locale);
  const consents = consentRows(form, r.consent_snapshot);
  const times = [
    ['createdAt', r.created_at],
    ['confirmedAt', r.confirmed_at],
    ['waitlistedAt', r.waitlisted_at],
    ['checkedInAt', r.checked_in_at],
    ['cancelledAt', r.cancelled_at],
  ] as const;
  return (
    <>
      <PanelBaslik boy="kucuk">{`${r.user.first_name} ${r.user.last_name}`}</PanelBaslik>
      <SectionCard aria-labelledby="registrant-title">
        <h2 id="registrant-title">{t('registrant')}</h2>
        <DescriptionList>
          {r.user.university ? (
            <>
              <dt>{t('university')}</dt>
              <dd>{r.user.university.name}</dd>
            </>
          ) : null}
          {r.user.department ? (
            <>
              <dt>{t('department')}</dt>
              <dd>{r.user.department.name}</dd>
            </>
          ) : null}
          {r.user.class_year ? (
            <>
              <dt>{t('classYear')}</dt>
              <dd>{r.user.class_year}</dd>
            </>
          ) : null}
          <dt>{t('status')}</dt>
          <dd>
            <Badge variant={statusBadgeVariant(r.status)}>{tStatus(r.status)}</Badge>
          </dd>
          <dt>{t('source')}</dt>
          <dd>{t(`sources.${r.source}`)}</dd>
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
          {r.decision_note ? (
            <>
              <dt>{t('decisionNote')}</dt>
              <dd>{r.decision_note}</dd>
            </>
          ) : null}
        </DescriptionList>
      </SectionCard>
      <Answers id="registration-answers" title={t('answers')} rows={answers} />
      {sensitive.length > 0 ? (
        <SectionCard aria-labelledby="registration-sensitive">
          <h2 id="registration-sensitive">{t('sensitive')}</h2>
          <p>{t('sensitiveNote')}</p>
          <AnswerList rows={sensitive} />
        </SectionCard>
      ) : null}
      <Answers id="registration-consents" title={t('consents')} rows={consents} />
    </>
  );
}

async function Answers({ id, title, rows }: { id: string; title: string; rows: AnswerRow[] }) {
  if (rows.length === 0) return null;
  return (
    <SectionCard aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <AnswerList rows={rows} />
    </SectionCard>
  );
}

async function AnswerList({ rows }: { rows: AnswerRow[] }) {
  const t = await getTranslations('myEvents');
  return (
    <DescriptionList>
      {rows.map((row) => (
        <div key={row.key}>
          <dt>{row.label}</dt>
          <dd>{row.value.kind === 'bool' ? t(row.value.value ? 'yes' : 'no') : row.value.text}</dd>
        </div>
      ))}
    </DescriptionList>
  );
}
