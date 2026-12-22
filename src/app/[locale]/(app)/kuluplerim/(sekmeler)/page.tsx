import { getTranslations } from 'next-intl/server';

import { BosDurum } from '@/components/koro/bos-durum';
import { wholePage } from '@/components/shell/whole-page';
import { buttonVariants } from '@/components/ui/button';
import { BildirimAnahtari } from '@/features/follows/components/bildirim-anahtari';
import { KulupSatiri, KulupSatirlari } from '@/features/follows/components/kulup-satiri';
import { PAGE_SIZE, readMineList } from '@/features/me/list';
import { appTitle } from '@/features/me/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { Pager } from '@/features/public/components/pager';
import type { ListPageProps } from '@/features/public/list-page';
import { CLUBS_PATH } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import {
  getListMyFollowsUrl,
  type listMyFollowsResponse,
} from '@/lib/api/generated/endpoints/feed/feed';
import { FOLLOWS_PATH } from '@/lib/routes';

export const generateMetadata = appTitle('follows');

/**
 * Kulüplerim › Takip (koro-design B22, WEB-111; `listMyFollows`, org kimin takip ettiğini görmez): satırda takibin
 * nedeni (kendi takibin, üyeliğin, üniversiten) ve hemen etkili "Bildirimler" anahtarı (`followOrg { notify }`).
 * Takibi bırakmak kuruluşun sayfasından (prototipte listede yok); üyelik ve üniversite takipleri için alt not.
 */
async function Page(props: ListPageProps) {
  const { cursor } = await readMineList(props);
  const [t, page] = await Promise.all([
    getTranslations('follows'),
    fetchMine<listMyFollowsResponse>(getListMyFollowsUrl({ limit: PAGE_SIZE, cursor })),
  ]);
  if (page.items.length === 0 && !cursor) {
    return (
      <BosDurum
        kind="start"
        title={t('empty')}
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
        {page.items.map((f) => (
          <KulupSatiri
            key={f.org.org_id}
            org={f.org}
            detail={t(`sources.${f.source}`)}
            action={<BildirimAnahtari orgId={f.org.org_id} name={f.org.name} initial={f.notify} />}
          />
        ))}
      </KulupSatirlari>
      <p className="mt-5 mb-0 text-sm text-muted-foreground">{t('myClubs.autoFollowNote')}</p>
      <Pager path={FOLLOWS_PATH} nextCursor={page.next_cursor} />
    </>
  );
}

export default wholePage(Page);
