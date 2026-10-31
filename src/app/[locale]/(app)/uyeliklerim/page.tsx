import { getTranslations } from 'next-intl/server';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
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
        <CardList>
          {page.items.map((m) => (
            <CardListItem key={m.membership_id}>
              <p className="mb-0 font-semibold">
                <OrgName org={m.org} />
              </p>
              <p className="mb-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                {labelOr(roles, m.role)}{' '}
                <Badge variant={statusBadgeVariant(m.status)}>
                  {t(`membershipStatuses.${m.status}`)}
                </Badge>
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
            </CardListItem>
          ))}
        </CardList>
      ) : (
        <EmptyState title={t('membershipsEmpty')} />
      )}
      <Pager path={MEMBERSHIPS_PATH} nextCursor={page.next_cursor} />
    </main>
  );
}
