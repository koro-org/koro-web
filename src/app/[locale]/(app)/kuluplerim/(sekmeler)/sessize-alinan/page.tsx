import { getTranslations } from 'next-intl/server';

import { BosDurum } from '@/components/koro/bos-durum';
import { wholePage } from '@/components/shell/whole-page';
import { KulupSatiri, KulupSatirlari } from '@/features/follows/components/kulup-satiri';
import { EylemDugmesi } from '@/features/me/components/eylem-dugmesi';
import { PAGE_SIZE, readMineList } from '@/features/me/list';
import { appTitle } from '@/features/me/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { Pager } from '@/features/public/components/pager';
import type { ListPageProps } from '@/features/public/list-page';
import {
  getListMyMutesUrl,
  type listMyMutesResponse,
} from '@/lib/api/generated/endpoints/feed/feed';
import { MUTES_PATH } from '@/lib/routes';

export const generateMetadata = appTitle('mutes');

/**
 * Kulüplerim › Sessize alınan (koro-design B22, WEB-111; `listMyMutes`): sessizdeki kuruluşun gönderileri akışta
 * görünmez, sayfası okunur kalır. "Sesi aç" onaysız (geri alınabilir), sonucu kısa bildirim söyler.
 */
async function Page(props: ListPageProps) {
  const { cursor } = await readMineList(props);
  const [t, page] = await Promise.all([
    getTranslations('follows'),
    fetchMine<listMyMutesResponse>(getListMyMutesUrl({ limit: PAGE_SIZE, cursor })),
  ]);
  if (page.items.length === 0 && !cursor) {
    return <BosDurum kind="start" title={t('mutesEmpty')} />;
  }
  return (
    <>
      <KulupSatirlari>
        {page.items.map((org) => (
          <KulupSatiri
            key={org.org_id}
            org={org}
            detail={t('myClubs.muted')}
            action={
              <EylemDugmesi
                action={{ kind: 'unmute', orgId: org.org_id }}
                label={t('actions.unmute')}
                done={t('myClubs.unmuteDone')}
              />
            }
          />
        ))}
      </KulupSatirlari>
      <Pager path={MUTES_PATH} nextCursor={page.next_cursor} />
    </>
  );
}

export default wholePage(Page);
