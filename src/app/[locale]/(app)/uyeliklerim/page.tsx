import { getTranslations } from 'next-intl/server';

import { FollowsNav } from '@/features/follows/components/follows-nav';
import { OrgName } from '@/features/follows/components/org-name';
import { EventTime } from '@/features/events/components/event-time';
import { MeActionButton } from '@/features/me/components/me-action-button';
import { PAGE_SIZE, readMineList } from '@/features/me/list';
import { appTitle } from '@/features/me/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { Pager } from '@/features/public/components/pager';
import type { ListPageProps } from '@/features/public/list-page';
import { labelOr } from '@/features/public/labels';
import {
  getListMyMembershipsUrl,
  type listMyMembershipsResponse,
} from '@/lib/api/generated/endpoints/orgs/orgs';
import { MEMBERSHIPS_PATH } from '@/lib/routes';

export const generateMetadata = appTitle('memberships');

/**
 * Üyeliklerim (`listMyMemberships`; Go varsayılanı bekleyen + etkin, hassas kulüp üyelikleri yalnız sahibine).
 * Ayrıl / isteği geri çek onay ister; son yönetici ayrılamaz (Go `orgs.last_admin`).
 */
export default async function Page(props: ListPageProps) {
  const { cursor } = await readMineList(props);
  const [t, roles, page] = await Promise.all([
    getTranslations('follows'),
    getTranslations('follows.roles'),
    fetchMine<listMyMembershipsResponse>(getListMyMembershipsUrl({ limit: PAGE_SIZE, cursor })),
  ]);
  return (
    <main id="main">
      <h1>{t('membershipsTitle')}</h1>
      <FollowsNav current={MEMBERSHIPS_PATH} />
      {page.items.length > 0 ? (
        <ul>
          {page.items.map((m) => (
            <li key={m.membership_id}>
              <p>
                <OrgName org={m.org} />
              </p>
              <p>
                {labelOr(roles, m.role)} · {t(`membershipStatuses.${m.status}`)}
                {m.joined_at ? (
                  <>
                    {' · '}
                    {t('joinedAt')} <EventTime value={m.joined_at} />
                  </>
                ) : null}
              </p>
              {m.status === 'ended' ? null : (
                <MeActionButton
                  action={{ kind: 'leaveMembership', membershipId: m.membership_id }}
                  label={t(m.status === 'pending' ? 'actions.withdrawJoin' : 'actions.leave')}
                  confirm={t(m.status === 'pending' ? 'withdrawJoinConfirm' : 'leaveConfirm', {
                    name: m.org.name,
                  })}
                />
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p>{t('membershipsEmpty')}</p>
      )}
      <Pager path={MEMBERSHIPS_PATH} nextCursor={page.next_cursor} />
    </main>
  );
}
