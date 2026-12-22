import { getTranslations } from 'next-intl/server';

import { BosDurum } from '@/components/koro/bos-durum';
import { wholePage } from '@/components/shell/whole-page';
import { buttonVariants } from '@/components/ui/button';
import { KulupSatiri, KulupSatirlari } from '@/features/follows/components/kulup-satiri';
import { MeOnayDugmesi } from '@/features/me/components/onay-penceresi';
import { KoroDurum } from '@/features/me/components/site-page';
import { PAGE_SIZE, readMineList } from '@/features/me/list';
import { appTitle } from '@/features/me/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { Pager } from '@/features/public/components/pager';
import type { ListPageProps } from '@/features/public/list-page';
import { CLUBS_PATH } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import {
  getListMyMembershipsUrl,
  type listMyMembershipsResponse,
} from '@/lib/api/generated/endpoints/orgs/orgs';
import { MEMBERSHIPS_PATH } from '@/lib/routes';

export const generateMetadata = appTitle('memberships');

/**
 * Kulüplerim › Üyelik (koro-design B22, WEB-111; `listMyMemberships`, Go varsayılanı bekleyen + etkin, hassas kulüp
 * üyelikleri yalnız sahibine): "Üyesin" / "İsteğin bekliyor" rozeti; etkin üyelikte onaylı "Üyelikten ayrıl", bekleyen
 * istekte onaylı "İsteği geri çek" (aynı uç; son yönetici ayrılamaz: Go `orgs.last_admin`).
 */
async function Page(props: ListPageProps) {
  const { cursor } = await readMineList(props);
  const [t, page] = await Promise.all([
    getTranslations('follows'),
    fetchMine<listMyMembershipsResponse>(getListMyMembershipsUrl({ limit: PAGE_SIZE, cursor })),
  ]);
  if (page.items.length === 0 && !cursor) {
    return (
      <BosDurum
        kind="start"
        title={t('membershipsEmpty')}
        action={
          <Link href={CLUBS_PATH} className={buttonVariants({ size: 'sm' })}>
            {t('myClubs.discover')}
          </Link>
        }
      />
    );
  }
  return (
    <>
      <KulupSatirlari>
        {page.items.map((m) => {
          const pending = m.status === 'pending';
          const university = m.status === 'active' && m.org.kind === 'university';
          const action = pending ? 'withdraw' : university ? 'stepDown' : 'leave';
          return (
            <KulupSatiri
              key={m.membership_id}
              org={m.org}
              detail={
                <KoroDurum tur={pending ? 'bekleme' : m.status === 'active' ? 'kayitli' : 'dolu'}>
                  {t(`myClubs.membership.${m.status}`)}
                </KoroDurum>
              }
              action={
                m.status === 'ended' ? null : (
                  <MeOnayDugmesi
                    action={{ kind: 'leaveMembership', membershipId: m.membership_id }}
                    labels={{
                      trigger: t(`myClubs.${action}.trigger`),
                      title: t(`myClubs.${action}.title`, { name: m.org.name }),
                      description:
                        university && m.role === 'university_rep'
                          ? t('myClubs.stepDown.representative')
                          : t(`myClubs.${action}.description`),
                      confirm: t(`myClubs.${action}.trigger`),
                      done: t(`myClubs.${action}.done`),
                    }}
                  />
                )
              }
            />
          );
        })}
      </KulupSatirlari>
      <Pager path={MEMBERSHIPS_PATH} nextCursor={page.next_cursor} />
    </>
  );
}

export default wholePage(Page);
