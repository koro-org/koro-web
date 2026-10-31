import { getTranslations } from 'next-intl/server';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { EventTime } from '@/features/events/components/event-time';
import { FollowsNav } from '@/features/follows/components/follows-nav';
import { MeActionButton } from '@/features/me/components/me-action-button';
import { PAGE_SIZE, readMineList } from '@/features/me/list';
import { appTitle } from '@/features/me/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { Pager } from '@/features/public/components/pager';
import type { ListPageProps } from '@/features/public/list-page';
import { CLUBS_PATH } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import {
  getListMyClubClaimsUrl,
  type listMyClubClaimsResponse,
} from '@/lib/api/generated/endpoints/directory/directory';
import { CLUB_CLAIMS_PATH } from '@/lib/routes';

export const generateMetadata = appTitle('clubClaims');

/** Kulüp sahiplik taleplerim (`listMyClubClaims`); yalnız bekleyen talep geri çekilebilir (Go `directory.claim_state`). */
export default async function Page(props: ListPageProps) {
  const { cursor } = await readMineList(props);
  const [t, page] = await Promise.all([
    getTranslations('follows'),
    fetchMine<listMyClubClaimsResponse>(getListMyClubClaimsUrl({ limit: PAGE_SIZE, cursor })),
  ]);
  return (
    <main id="main">
      <h1>{t('clubClaimsTitle')}</h1>
      <FollowsNav current={CLUB_CLAIMS_PATH} />
      <p className="text-muted-foreground">
        {t('clubClaimsHint')} <Link href={CLUBS_PATH}>{t('clubClaimsHintLink')}</Link>
      </p>
      {page.items.length > 0 ? (
        <CardList>
          {page.items.map((c) => (
            <CardListItem key={c.claim_id}>
              <p className="mb-0 font-semibold">{c.club_name}</p>
              <DescriptionList>
                <dt>{t('claimStatus')}</dt>
                <dd>
                  <Badge variant={statusBadgeVariant(c.status)}>
                    {t(`claimStatuses.${c.status}`)}
                  </Badge>
                </dd>
                <dt>{t('claimRole')}</dt>
                <dd>{c.role_in_club}</dd>
                <dt>{t('claimCreatedAt')}</dt>
                <dd>
                  <EventTime value={c.created_at} />
                </dd>
                {c.decided_at ? (
                  <>
                    <dt>{t('claimDecidedAt')}</dt>
                    <dd>
                      <EventTime value={c.decided_at} />
                    </dd>
                  </>
                ) : null}
              </DescriptionList>
              {c.status === 'pending' ? (
                <MeActionButton
                  action={{ kind: 'withdrawClubClaim', claimId: c.claim_id }}
                  label={t('actions.withdrawClaim')}
                  confirm={t('withdrawClaimConfirm', { name: c.club_name })}
                />
              ) : null}
            </CardListItem>
          ))}
        </CardList>
      ) : (
        <EmptyState title={t('clubClaimsEmpty')} />
      )}
      <Pager path={CLUB_CLAIMS_PATH} nextCursor={page.next_cursor} />
    </main>
  );
}
