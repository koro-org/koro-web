import 'server-only';

import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import { bolumHatasiMi, istekKimligi } from '@/components/koro/panel/hata';
import { PanelHata } from '@/components/koro/panel/panel-hata';
import { YalinKart } from '@/components/koro/panel/panel-p2';
import { BolumBasligi, ikincilClassName } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import { fetchMine } from '@/features/me/server/fetch';
import { idParam, type SearchParams } from '@/features/org/list';
import type { OrgContext } from '@/features/org/server/context';
import { Link } from '@/i18n/navigation';
import {
  getGetPostManageUrl,
  type getPostManageResponse,
} from '@/lib/api/generated/endpoints/feed/feed';
import {
  getGetDispatchUrl,
  getGetSegmentUrl,
  type getDispatchResponse,
  type getSegmentResponse,
} from '@/lib/api/generated/endpoints/outreach/outreach';
import type { AudienceCountDTO, DispatchDTO } from '@/lib/api/generated/model';
import { DISPATCH_PARAM } from '@/lib/routes';

import { CancelDispatch } from '../components/cancel-dispatch';
import { DispatchDetail, DispatchStatusChip } from '../components/dispatch-detail';
import { DispatchDrawer } from '../components/dispatch-drawer';

/**
 * Gönderim ayrıntısı çekmecesi (`getDispatch`; WEB-196, tasarım cevabı E41): ayrı sayfa yok, duyurular listesinde ve
 * duyuru sayfasında `?gonderim=<id>` ile açılır. Okuma sayfanın `guardOrgPage`'i içinde beklenir (403 sayfanın
 * kapısına düşer). Sayılar Go'nun yayımlanmış tahminleri; kişisel veri yok, adreste yalnız kayıt kimliği.
 *
 * Aynı içerik `<noscript>` içinde sayfanın başında da durur: çekmece (Radix) JavaScript ister. Bulunamayan gönderim
 * (Go 404) ve bölüm hatası (5xx) çekmecenin içinde söylenir, altındaki sayfa düşmez. Gönderinin başlığı ve kitlenin adı
 * ek okumadır: okunamazsa yalnız o parça düşer.
 */
export async function renderDispatchDrawer(
  ctx: OrgContext,
  search: SearchParams,
  {
    closeHref,
    post,
  }: {
    /** Çekmecesiz adres (süzgeçler korunur): JS'siz "Kapat" bağlantısı. */
    closeHref: string;
    /** Duyurunun kendi sayfası: yalnız bu duyurunun gönderimi açılır, "Duyuruyu gör" yok. */
    post?: { title: string; dispatchId?: string };
  },
): Promise<ReactNode> {
  const id = idParam(search, DISPATCH_PARAM);
  if (!id || (post && post.dispatchId !== id)) return null;
  const t = await getTranslations('outreach');
  const view = await readView(ctx, id, post?.title);
  const title = t('detail.baslik');
  const { dispatch } = view;
  const body = dispatch ? (
    <>
      <DispatchStatusChip status={dispatch.status} />
      <DispatchDetail
        dispatch={dispatch}
        segment={view.segment}
        segmentHref={
          view.segment && dispatch.segment_id ? ctx.paths.segment(dispatch.segment_id) : undefined
        }
      />
    </>
  ) : view.error ? (
    <PanelHata istekKimligi={istekKimligi(view.error)} />
  ) : (
    <BosDurum
      kind="no-results"
      title={t('detail.bulunamadi')}
      description={t('detail.bulunamadiMetin')}
    />
  );
  const postLink =
    dispatch && !post ? (
      <Link
        href={ctx.paths.post(dispatch.post_id)}
        className={buttonVariants({ variant: 'secondary', size: 'sm' })}
      >
        {t('detail.duyuruyuGor')}
      </Link>
    ) : null;
  return (
    <>
      <noscript>
        <YalinKart aria-labelledby="gonderim-ayrintisi" className="gap-4">
          <BolumBasligi id="gonderim-ayrintisi">{title}</BolumBasligi>
          {view.title ? <p className={ikincilClassName}>{view.title}</p> : null}
          {body}
          <div className="flex flex-wrap gap-3">
            <Link href={closeHref} className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
              {t('detail.kapat')}
            </Link>
            {postLink}
          </div>
        </YalinKart>
      </noscript>
      <DispatchDrawer
        key={id}
        dispatchId={id}
        title={title}
        description={view.title}
        actions={
          <>
            {dispatch?.status === 'scheduled' ? (
              <CancelDispatch orgId={ctx.orgId} dispatchId={id} />
            ) : null}
            {postLink}
          </>
        }
      >
        {body}
      </DispatchDrawer>
    </>
  );
}

type View = {
  dispatch?: DispatchDTO;
  error?: unknown;
  title?: string;
  segment?: { name: string; estimate: AudienceCountDTO | undefined };
};

async function readView(ctx: OrgContext, id: string, postTitle?: string): Promise<View> {
  let dispatch: DispatchDTO | null;
  try {
    dispatch = await fetchMine<getDispatchResponse>(getGetDispatchUrl(ctx.orgId, id), {
      missing: [404],
    });
  } catch (error) {
    if (!bolumHatasiMi(error)) throw error;
    return { error, title: postTitle };
  }
  if (!dispatch) return { title: postTitle };
  const { post_id: postId, segment_id: segmentId } = dispatch;
  const [post, segment] = await Promise.all([
    postTitle === undefined
      ? optional(() =>
          fetchMine<getPostManageResponse>(getGetPostManageUrl(ctx.orgId, postId), {
            missing: [403, 404],
          }),
        )
      : null,
    segmentId
      ? optional(() =>
          fetchMine<getSegmentResponse>(getGetSegmentUrl(ctx.orgId, segmentId), {
            missing: [403, 404],
          }),
        )
      : null,
  ]);
  return {
    dispatch,
    title: postTitle ?? (post?.title || undefined),
    ...(segment ? { segment: { name: segment.name, estimate: segment.count } } : {}),
  };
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
