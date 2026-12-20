'use client';

import { useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { adminListUserConsents } from '@/lib/api/generated/endpoints/consent/consent';
import { adminListUserDeliveries } from '@/lib/api/generated/endpoints/notify/notify';
import { adminGetStudentProfile } from '@/lib/api/generated/endpoints/students/students';
import type {
  AdminStudentViewDTO,
  ConsentProofDTO,
  ConsentProofList,
  DeliveryDTO,
  DeliveryList,
} from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';

import { BreakGlassRead } from '../../components/break-glass-read';
import { DateTime } from '../../components/date-time';
import { useEnumLabel } from '../../components/use-enum-label';
import { ADMIN_PAGE_SIZE } from '../../list';
import { canHint } from '../../roles';

/**
 * Kişinin kayıtlarına gerekçeli erişim (03 §6.3 break-glass; 04 §V.5): öğrenci profili (`adminGetStudentProfile`:
 * destek/pad gerekçeyle, DPO açık KVKK başvurusunun kimliğiyle), rıza ispatı (`adminListUserConsents`: destek
 * gerekçeyle, DPO gerekçesiz), bildirim teslim kayıtları (`adminListUserDeliveries`: destek/pad gerekçeyle; içerik ve
 * adres yok). Her okuma Go'da denetlenir ve kişiye gerekçesiyle bildirilir. Sonuçlar yalnız bileşen belleğinde
 * (`BreakGlassRead`). Hassas kulüp üyeliği, form cevapları, CV ve talent Go'dan hiç gelmez.
 */
export function UserRecords({ userId, roles }: { userId: string; roles: readonly string[] }) {
  const t = useTranslations('admin.users.records');
  const dpoOnly = roles.includes('dpo') && !roles.includes('support');
  return (
    <>
      {canHint(roles, 'userStudentProfile') ? (
        <BreakGlassRead
          id="admin-user-student-profile"
          title={t('profile.title')}
          intro={dpoOnly ? t('profile.introDpo') : t('profile.intro')}
          submitLabel={t('profile.submit')}
          read={async (headers) => okData(await adminGetStudentProfile(userId, { headers }))}
        >
          {(profile) => <StudentProfileView profile={profile} />}
        </BreakGlassRead>
      ) : null}
      {canHint(roles, 'userConsents') ? (
        <BreakGlassRead
          id="admin-user-consents"
          title={t('consents.title')}
          intro={dpoOnly ? t('consents.introDpo') : t('consents.intro')}
          submitLabel={t('consents.submit')}
          optionalReason={dpoOnly}
          read={async (headers) =>
            okData(await adminListUserConsents(userId, { limit: ADMIN_PAGE_SIZE }, { headers }))
          }
        >
          {(first, headers) => <ConsentList userId={userId} first={first} headers={headers} />}
        </BreakGlassRead>
      ) : null}
      {canHint(roles, 'userDeliveries') ? (
        <BreakGlassRead
          id="admin-user-deliveries"
          title={t('deliveries.title')}
          intro={t('deliveries.intro')}
          submitLabel={t('deliveries.submit')}
          read={async (headers) =>
            okData(await adminListUserDeliveries(userId, { limit: ADMIN_PAGE_SIZE }, { headers }))
          }
        >
          {(first, headers) => <DeliveryListView userId={userId} first={first} headers={headers} />}
        </BreakGlassRead>
      ) : null}
    </>
  );
}

function StudentProfileView({ profile: s }: { profile: AdminStudentViewDTO }) {
  const t = useTranslations('admin.users.records.profile');
  const label = useEnumLabel();
  const p = s.profile;
  return (
    <DescriptionList>
      <dt>{t('name')}</dt>
      <dd>{[s.first_name, s.last_name].filter(Boolean).join(' ')}</dd>
      <dt>{t('email')}</dt>
      <dd>{s.email}</dd>
      {s.birth_date ? (
        <>
          <dt>{t('birthDate')}</dt>
          <dd>{s.birth_date}</dd>
        </>
      ) : null}
      <dt>{t('verification')}</dt>
      <dd>
        {label('profile.edu.statuses', s.student.status)}
        {s.student.university ? ` · ${s.student.university.name}` : null}
      </dd>
      {p.headline ? (
        <>
          <dt>{t('headline')}</dt>
          <dd>{p.headline}</dd>
        </>
      ) : null}
      {p.about ? (
        <>
          <dt>{t('about')}</dt>
          <dd>{p.about}</dd>
        </>
      ) : null}
      {p.department ? (
        <>
          <dt>{t('department')}</dt>
          <dd>
            {p.department.name}
            {p.class_year ? ` · ${t('classYear', { year: p.class_year })}` : null}
          </dd>
        </>
      ) : null}
      <dt>{t('skills')}</dt>
      <dd>{p.skills.length ? p.skills.map((k) => k.name || k.skill_id).join(', ') : t('none')}</dd>
      <dt>{t('languages')}</dt>
      <dd>
        {p.languages.length
          ? p.languages
              .map(
                (l) =>
                  `${label('profile.languageNames', l.language_code)} (${label('profile.languageLevels', l.level)})`,
              )
              .join(', ')
          : t('none')}
      </dd>
      <dt>{t('experiences')}</dt>
      <dd>
        {p.experiences.length === 0 ? (
          t('none')
        ) : (
          <CardList>
            {p.experiences.map((e) => (
              <CardListItem key={e.experience_id}>
                <p>
                  {e.title}
                  {e.organization_name ? ` · ${e.organization_name}` : null} ·{' '}
                  {label('profile.experiences.kinds', e.kind)} · {e.start_month}–
                  {e.end_month ?? t('ongoing')}
                </p>
              </CardListItem>
            ))}
          </CardList>
        )}
      </dd>
      <dt>{t('privacy')}</dt>
      <dd>
        {t('privacyFlags', {
          discoverable: String(s.privacy.discoverable),
          contact: String(s.privacy.show_contact_on_grant),
          clubs: String(s.privacy.show_clubs_on_grant),
        })}
      </dd>
      {s.registrations ? (
        <>
          <dt>{t('registrations')}</dt>
          <dd>
            {s.registrations.length === 0 ? (
              t('none')
            ) : (
              <CardList>
                {s.registrations.map((r) => (
                  <CardListItem key={r.event_id}>
                    <p>
                      {r.event_title} · {r.status} · <DateTime iso={r.registered_at} />
                    </p>
                  </CardListItem>
                ))}
              </CardList>
            )}
          </dd>
        </>
      ) : null}
    </DescriptionList>
  );
}

function ConsentList({
  userId,
  first,
  headers,
}: {
  userId: string;
  first: ConsentProofList;
  headers: Record<string, string>;
}) {
  const t = useTranslations('admin.users.records.consents');
  const pages = useCursorPages<ConsentProofDTO>(first, (cursor) =>
    adminListUserConsents(userId, { limit: ADMIN_PAGE_SIZE, cursor }, { headers }),
  );
  if (pages.items.length === 0) return <EmptyState title={t('empty')} />;
  return (
    <>
      <ol>
        {pages.items.map((c) => (
          <li key={c.consent_id}>
            <DateTime iso={c.occurred_at} /> · <code>{c.purpose_code}</code> ·{' '}
            {t(`actions.${c.action}`)} · {t(`channels.${c.channel}`)}
            {c.text_sha256 ? (
              <>
                {' · '}
                {t('digest')} <code>{c.text_sha256}</code>
              </>
            ) : null}
            {c.ip ? ` · ${t('ip', { ip: c.ip })}` : null}
          </li>
        ))}
      </ol>
      <LoadMore pages={pages} />
    </>
  );
}

function DeliveryListView({
  userId,
  first,
  headers,
}: {
  userId: string;
  first: DeliveryList;
  headers: Record<string, string>;
}) {
  const t = useTranslations('admin.users.records.deliveries');
  const pages = useCursorPages<DeliveryDTO>(first, (cursor) =>
    adminListUserDeliveries(userId, { limit: ADMIN_PAGE_SIZE, cursor }, { headers }),
  );
  if (pages.items.length === 0) return <EmptyState title={t('empty')} />;
  return (
    <>
      <ol>
        {pages.items.map((d) => (
          <li key={d.delivery_id}>
            <DateTime iso={d.created_at} /> · {t(`channels.${d.channel}`)} ·{' '}
            <code>{d.template}</code> · {d.status}
          </li>
        ))}
      </ol>
      <LoadMore pages={pages} />
    </>
  );
}
