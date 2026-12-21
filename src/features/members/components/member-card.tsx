import { getFormatter, getTranslations } from 'next-intl/server';

import { PanelBaslik } from '@/components/koro/panel/panel-p2';
import { DescriptionList } from '@/components/ui/description-list';
import { RoleName } from '@/features/org/components/role-name';
import type { MemberCardDTO } from '@/lib/api/generated/model';

/**
 * Üye kartı (`getMemberCard`; WEB-010): kulüp yöneticisinin gördüğü yalnız Go'nun verdiği alanlar (e-posta, CV,
 * yetkinlik, başka kulüpler yok). Sunucuda, önbelleksiz çizilir; hassas kulüpte her okuma Go'da denetim kaydına yazılır.
 * Avatar imzalı kısa ömürlü adres olduğu için gösterilmez (tasarımla birlikte public avatar adresi gerekir).
 */
export async function MemberCard({ card }: { card: MemberCardDTO }) {
  const t = await getTranslations('members.card');
  const format = await getFormatter();
  const joined = card.membership.joined_at;
  return (
    <article aria-labelledby="member-card-title">
      <PanelBaslik id="member-card-title">{`${card.first_name} ${card.last_name}`}</PanelBaslik>
      <DescriptionList>
        {card.university ? (
          <>
            <dt>{t('university')}</dt>
            <dd>{card.university.name}</dd>
          </>
        ) : null}
        {card.department ? (
          <>
            <dt>{t('department')}</dt>
            <dd>{card.department.name}</dd>
          </>
        ) : null}
        {card.class_year ? (
          <>
            <dt>{t('classYear')}</dt>
            <dd>{card.class_year}</dd>
          </>
        ) : null}
        <dt>{t('role')}</dt>
        <dd>
          <RoleName role={card.membership.role} />
        </dd>
        {joined ? (
          <>
            <dt>{t('joinedAt')}</dt>
            <dd>
              <time dateTime={joined}>
                {format.dateTime(new Date(joined), { dateStyle: 'long' })}
              </time>
            </dd>
          </>
        ) : null}
        {card.club_event_registrations_count !== null ? (
          <>
            <dt>{t('registrations')}</dt>
            <dd>{card.club_event_registrations_count}</dd>
          </>
        ) : null}
      </DescriptionList>
    </article>
  );
}
