import 'server-only';

import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import { bolumHatasiMi, istekKimligi } from '@/components/koro/panel/hata';
import { PanelHata } from '@/components/koro/panel/panel-hata';
import { PanelBaslik, PanelSayfa, YalinKart } from '@/components/koro/panel/panel-p2';
import { buttonVariants } from '@/components/ui/button';
import { fetchMine } from '@/features/me/server/fetch';
import { ORG_PAGE_SIZE, type SearchParams } from '@/features/org/list';
import type { OrgContext } from '@/features/org/server/context';
import { Pager } from '@/features/public/components/pager';
import { CURSOR_PARAM, readCursor } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import {
  getGetPostManageUrl,
  type getPostManageResponse,
} from '@/lib/api/generated/endpoints/feed/feed';
import {
  getGetDispatchUrl,
  getGetSegmentUrl,
  getListDispatchesUrl,
  type getDispatchResponse,
  type getSegmentResponse,
  type listDispatchesResponse,
} from '@/lib/api/generated/endpoints/outreach/outreach';
import { isUuid } from '@/lib/ids';

import { CancelDispatch } from '../components/cancel-dispatch';
import {
  DispatchDetailCards,
  DispatchStatusChip,
  DispatchTable,
} from '../components/dispatch-detail';

/**
 * Dağıtım sayfaları (WEB-011 kulüp, WEB-052 şirket; aynı iskelet, okumalar sayfanın `guardOrgPage`'i içinde). Dağıtım
 * hedefli gönderiden planlanır (gönderi listesindeki "kitleye bildir" ya da hedefli gönderi formu). Sayılar Go'nun
 * yayımlanmış tahminleri (k ≥ 10); şirketin dağıtımı ticaridir (yalnız rızalılara, `targeted_dispatch` hakkı; iptal
 * hakkı iade eder). Kişisel veri yok: imleç URL'de.
 */

/** Gönderimler (`listDispatches`, en yeni önce; WEB-113 P2 tablo): satır gönderim ayrıntısına gider. */
export async function renderDispatchList(
  ctx: OrgContext,
  search: SearchParams,
): Promise<ReactNode> {
  const cursor = readCursor(search[CURSOR_PARAM]);
  const [t, page] = await Promise.all([
    getTranslations('outreach'),
    fetchMine<listDispatchesResponse>(
      getListDispatchesUrl(ctx.orgId, { limit: ORG_PAGE_SIZE, cursor }),
    ),
  ]);
  return (
    <main id="main">
      <PanelSayfa genis>
        <PanelBaslik>{t('list.title')}</PanelBaslik>
        {page.items.length === 0 ? (
          <YalinKart>
            <BosDurum
              kind="start"
              title={t('list.empty')}
              action={
                <Link href={ctx.paths.posts} className={buttonVariants()}>
                  {t('list.toPosts')}
                </Link>
              }
            />
          </YalinKart>
        ) : (
          <DispatchTable items={page.items} href={ctx.paths.dispatch} />
        )}
        <Pager path={ctx.paths.dispatches} nextCursor={page.next_cursor} />
      </PanelSayfa>
    </main>
  );
}

/**
 * Gönderim ayrıntısı (`getDispatch`; WEB-113 prototip P2 `gonderim.html`): başlık = gönderinin başlığı + durum çipi,
 * sağda planlanmışsa "İptal et" (onay penceresi), değilse "Duyuruyu gör"; kartlar `DispatchDetailCards`. Gönderinin
 * başlığı (`getPostManage`) ve kitlenin adı (`getSegment`) ek okumadır: okunamazsa yalnız o parça düşer. Bulunamayan
 * gönderim (Go 404) sayfada "Gönderim bulunamadı."; bölüm hatası (5xx) yerinde "Yüklenemedi.".
 */
export async function renderDispatch(ctx: OrgContext, dispatchId: string): Promise<ReactNode> {
  if (!isUuid(dispatchId)) notFound();
  const t = await getTranslations('outreach');
  const sayfa = (icerik: ReactNode, baslik: ReactNode = t('detail.bosBaslik'), sag?: ReactNode) => (
    <main id="main">
      <PanelSayfa>
        <PanelBaslik sag={sag}>{baslik}</PanelBaslik>
        {icerik}
      </PanelSayfa>
    </main>
  );
  let dispatch;
  try {
    dispatch = await fetchMine<getDispatchResponse>(getGetDispatchUrl(ctx.orgId, dispatchId), {
      missing: [404],
    });
  } catch (error) {
    if (!bolumHatasiMi(error)) throw error;
    return sayfa(
      <YalinKart>
        <PanelHata istekKimligi={istekKimligi(error)} />
      </YalinKart>,
    );
  }
  if (!dispatch) {
    return sayfa(
      <YalinKart>
        <BosDurum
          kind="no-results"
          title={t('detail.bulunamadi')}
          description={t('detail.bulunamadiMetin')}
          action={
            <Link href={ctx.paths.posts} className={buttonVariants()}>
              {t('detail.gonderilereDon')}
            </Link>
          }
        />
      </YalinKart>,
    );
  }
  const [post, segment] = await Promise.all([
    optional(() =>
      fetchMine<getPostManageResponse>(getGetPostManageUrl(ctx.orgId, dispatch.post_id), {
        missing: [403, 404],
      }),
    ),
    dispatch.segment_id
      ? optional(() =>
          fetchMine<getSegmentResponse>(getGetSegmentUrl(ctx.orgId, dispatch.segment_id!), {
            missing: [403, 404],
          }),
        )
      : null,
  ]);
  const baslik = post?.title || undefined;
  return sayfa(
    <DispatchDetailCards
      dispatch={dispatch}
      baslik={baslik}
      segment={segment ? { name: segment.name, estimate: segment.count } : undefined}
      segmentHref={segment ? ctx.paths.segment(segment.segment_id) : undefined}
    />,
    <>
      {baslik ?? t('detail.bosBaslik')} <DispatchStatusChip status={dispatch.status} />
    </>,
    dispatch.status === 'scheduled' ? (
      <CancelDispatch orgId={ctx.orgId} dispatchId={dispatch.dispatch_id} />
    ) : (
      <Link
        href={ctx.paths.post(dispatch.post_id)}
        className={buttonVariants({ variant: 'secondary' })}
      >
        {t('detail.duyuruyuGor')}
      </Link>
    ),
  );
}

/** İkincil okuma: bölüm hatası (5xx/ağ) yalnız o parçayı düşürür. */
async function optional<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    if (bolumHatasiMi(error)) return null;
    throw error;
  }
}
