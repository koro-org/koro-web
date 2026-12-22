import { getTranslations } from 'next-intl/server';

import { BosDurum } from '@/components/koro/bos-durum';
import { wholePage } from '@/components/shell/whole-page';
import { KulupSatiri, KulupSatirlari } from '@/features/follows/components/kulup-satiri';
import { MeOnayDugmesi } from '@/features/me/components/onay-penceresi';
import { KoroDurum, type KoroDurumTuru } from '@/features/me/components/site-page';
import { PAGE_SIZE, readMineList } from '@/features/me/list';
import { appTitle } from '@/features/me/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { Pager } from '@/features/public/components/pager';
import type { ListPageProps } from '@/features/public/list-page';
import {
  getListMyClubClaimsUrl,
  type listMyClubClaimsResponse,
} from '@/lib/api/generated/endpoints/directory/directory';
import { CLUB_CLAIMS_PATH } from '@/lib/routes';

export const generateMetadata = appTitle('clubClaims');

const CLAIM_TONE: Record<string, KoroDurumTuru> = {
  pending: 'bekleme',
  approved: 'kayitli',
};

/**
 * Kulüplerim › Sahiplenme (koro-design B22 `adim=sahiplenme`, A3'ün son adımı; WEB-111; `listMyClubClaims`):
 * "Görevin: …" + durum rozeti (Bekliyor · Onaylandı · Reddedildi · Geri çekildi); yalnız bekleyen başvuruda onaylı
 * "Başvuruyu geri çek" (Go `directory.claim_state`). Kulübün adı talepten (slug yok: bağlantısız).
 */
async function Page(props: ListPageProps) {
  const { cursor } = await readMineList(props);
  const [t, page] = await Promise.all([
    getTranslations('follows'),
    fetchMine<listMyClubClaimsResponse>(getListMyClubClaimsUrl({ limit: PAGE_SIZE, cursor })),
  ]);
  if (page.items.length === 0 && !cursor) {
    return <BosDurum kind="start" title={t('clubClaimsEmpty')} />;
  }
  return (
    <>
      <KulupSatirlari>
        {page.items.map((c) => (
          <KulupSatiri
            key={c.claim_id}
            org={{ org_id: c.club_id, name: c.club_name }}
            detail={
              <>
                {t('myClubs.claimRole', { role: c.role_in_club })}
                <span aria-hidden="true">·</span>
                <KoroDurum tur={CLAIM_TONE[c.status] ?? 'dolu'}>
                  {t(`claimStatuses.${c.status}`)}
                </KoroDurum>
              </>
            }
            action={
              c.status === 'pending' ? (
                <MeOnayDugmesi
                  action={{ kind: 'withdrawClubClaim', claimId: c.claim_id }}
                  labels={{
                    trigger: t('myClubs.withdrawClaim.trigger'),
                    title: t('myClubs.withdrawClaim.title'),
                    description: t('myClubs.withdrawClaim.description'),
                    confirm: t('myClubs.withdrawClaim.trigger'),
                    done: t('myClubs.withdrawClaim.done'),
                  }}
                />
              ) : null
            }
          />
        ))}
      </KulupSatirlari>
      <Pager path={CLUB_CLAIMS_PATH} nextCursor={page.next_cursor} />
    </>
  );
}

export default wholePage(Page);
