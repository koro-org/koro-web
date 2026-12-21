import 'server-only';

import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { bolumHatasiMi } from '@/components/koro/panel/hata';
import { Ikincil, PanelBaslik, PanelSayfa, YalinKart } from '@/components/koro/panel/panel-p2';
import { LinkTabs } from '@/components/ui/link-tabs';
import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { DuyuruKarti } from '@/features/company/insights/cards';
import { companyAdminHint } from '@/features/company/roles';
import { RichText } from '@/features/events/components/rich-text';
import { toRichBlocks } from '@/features/events/rich-text';
import { fetchMine } from '@/features/me/server/fetch';
import { enumParam, ORG_PAGE_SIZE, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import type { OrgContext } from '@/features/org/server/context';
import { audienceEstimate, clubMembersDefinition } from '@/features/outreach/estimate';
import { renderDispatchDrawer } from '@/features/outreach/server/dispatch-drawer';
import { Pager } from '@/features/public/components/pager';
import { readStats } from '@/features/stats/server/read';
import { CURSOR_PARAM, readCursor } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import {
  getListOrgEntitlementsUrl,
  type listOrgEntitlementsResponse,
} from '@/lib/api/generated/endpoints/entitlements/entitlements';
import {
  getGetPostStatsUrl,
  getListOrgPostsManageUrl,
  type getPostStatsResponse,
  type listOrgPostsManageResponse,
} from '@/lib/api/generated/endpoints/feed/feed';
import {
  getListDispatchesUrl,
  getListSegmentsUrl,
  type listDispatchesResponse,
  type listSegmentsResponse,
} from '@/lib/api/generated/endpoints/outreach/outreach';
import {
  getGetCompanyStatsUrl,
  type getCompanyStatsResponse,
} from '@/lib/api/generated/endpoints/stats/stats';
import type { GetCompanyStatsParams } from '@/lib/api/generated/model';
import { DISPATCH_PARAM, type PanelKind } from '@/lib/routes';

import { DispatchLink } from '../components/dispatch-link';
import { PostResultsEmpty, PostResultsTable } from '../components/post-results';
import { CreatePostForm, EditPostForm } from '../components/post-form';
import { PostRowActions } from '../components/post-row-actions';
import { PostStats } from '../components/post-stats';
import { CreateTargetedPostForm } from '../components/targeted-post-form';
import { CompanyCompose } from '../components/company-compose';
import { POST_STATUSES, postActions, toPostRow } from '../post-status';
import { loadEventOptions, openPostPage } from './post';

/**
 * Gönderi/duyuru sayfaları (WEB-011 kulüp, WEB-052 şirket; aynı iskelet). Bileşen değil işlevdir: okumalar sayfanın
 * `guardOrgPage`'i içinde beklenir. Panele özgü olan yalnız hedefli gönderinin kitlesidir (kulüp: kendi üyeleri, 03 k16;
 * şirket: segment ya da tanım düzenleyicisi + `targeted_post`/`targeted_dispatch` hakları, BE-013). Gönderi kişisel veri
 * değil: imleç URL'de.
 */

/**
 * Gönderiler = duyuru sonuçları (`listOrgPostsManage`; WEB-113 prototip P2 `gonderiler.html`): başlık + "Duyuru yaz",
 * şirkette dönemin "Duyuru erişimi" kartı (`getCompanyStats`, eylemsiz; okunamazsa kart düşer), durum sekmeleri, sonuç
 * tablosu (gönderim sütunu aynı sayfanın `listDispatches`'iyle birleştirilir), boş ve filtre-boş hâlleri, gönderim
 * ayrıntısı çekmecesi (`?gonderim=<id>`; WEB-196).
 */
export async function renderPostList(ctx: OrgContext, search: SearchParams): Promise<ReactNode> {
  const status = enumParam(search, STATUS_PARAM, POST_STATUSES);
  const cursor = readCursor(search[CURSOR_PARAM]);
  const query = {
    ...(status ? { [STATUS_PARAM]: status } : {}),
    ...(cursor ? { [CURSOR_PARAM]: cursor } : {}),
  };
  const listHref = (extra: Record<string, string> = {}) => {
    const params = new URLSearchParams({ ...query, ...extra }).toString();
    return params ? `${ctx.paths.posts}?${params}` : ctx.paths.posts;
  };
  const [t, page, dispatches, stats, drawer] = await Promise.all([
    getTranslations('postsManage'),
    fetchMine<listOrgPostsManageResponse>(
      getListOrgPostsManageUrl(ctx.orgId, {
        limit: ORG_PAGE_SIZE,
        cursor,
        ...(status ? { status: [status] } : {}),
      }),
    ),
    fetchMine<listDispatchesResponse>(getListDispatchesUrl(ctx.orgId, { limit: 100 }), {
      missing: [403],
    }),
    ctx.kind === 'company' && ctx.management ? readPostReach(ctx.orgId) : null,
    renderDispatchDrawer(ctx, search, { closeHref: listHref() }),
  ]);
  const byId = new Map((dispatches?.items ?? []).map((d) => [d.dispatch_id, d]));
  const empty = page.items.length === 0 && !cursor;
  return (
    <main id="main">
      <PanelSayfa genis>
        <PanelBaslik
          sag={
            <>
              {/* Şirkette hedefli kitle "Duyuru yaz" sihirbazının Kime? adımında seçilir (prototip yalnız "Duyuru yaz"). */}
              {ctx.kind === 'company' ? null : (
                <Link
                  className={buttonVariants({ variant: 'secondary' })}
                  href={ctx.paths.newTargetedPost}
                >
                  {t('sonuclar.hedefli')}
                </Link>
              )}
              <Link className={buttonVariants()} href={ctx.paths.newPost}>
                {t('sonuclar.yaz')}
              </Link>
            </>
          }
        >
          {t('sonuclar.baslik')}
        </PanelBaslik>
        {drawer}
        {empty && !status ? (
          <PostResultsEmpty
            filtered={false}
            newHref={ctx.paths.newPost}
            clearHref={ctx.paths.posts}
          />
        ) : (
          <>
            {stats ? <DuyuruKarti on="gonderiler" stats={stats} /> : null}
            <LinkTabs
              label={t('sonuclar.sekmeAdi')}
              value={status ?? 'all'}
              className="mb-0"
              items={[
                { value: 'all', href: ctx.paths.posts, label: t('list.allStatuses') },
                ...POST_STATUSES.map((value) => ({
                  value,
                  href: `${ctx.paths.posts}?${STATUS_PARAM}=${value}`,
                  label: t(`statuses.${value}`),
                })),
              ]}
            />
            {page.items.length === 0 ? (
              <PostResultsEmpty filtered newHref={ctx.paths.newPost} clearHref={ctx.paths.posts} />
            ) : (
              <PostResultsTable
                items={page.items}
                dispatches={byId}
                paths={ctx.paths}
                dispatchHref={(id) => listHref({ [DISPATCH_PARAM]: id })}
              />
            )}
            <Pager
              path={ctx.paths.posts}
              nextCursor={page.next_cursor}
              query={status ? { [STATUS_PARAM]: status } : {}}
            />
          </>
        )}
      </PanelSayfa>
    </main>
  );
}

/** Şirketin dönem sayıları (Duyuru erişimi kartı): okunamazsa (403/404/5xx) kart çizilmez, sayfa düşmez. */
async function readPostReach(orgId: string) {
  try {
    const read = await readStats<getCompanyStatsResponse>(
      (query) => getGetCompanyStatsUrl(orgId, query as GetCompanyStatsParams),
      { query: {}, invalid: false },
    );
    return read?.data ?? null;
  } catch (error) {
    if (bolumHatasiMi(error)) return null;
    throw error;
  }
}

/**
 * Yeni gönderi (taslak; `createPost`). Kitle: herkese açık ya da takipçiler. Şirkette üç adımlı "Duyuru yaz"
 * sihirbazı (`renderCompanyCompose`, WEB-114).
 */
export async function renderNewPost(ctx: OrgContext): Promise<ReactNode> {
  if (ctx.kind === 'company') return renderCompanyCompose(ctx, 'public');
  const [t, events] = await Promise.all([getTranslations('postsManage'), loadEventOptions(ctx)]);
  return (
    <main id="main">
      <PanelSayfa>
        <PanelBaslik>{t('newTitle')}</PanelBaslik>
        <YalinKart className="gap-4 [&>form]:mb-0">
          <Ikincil>{t('newIntro')}</Ikincil>
          <CreatePostForm orgId={ctx.orgId} kind={ctx.kind} events={events} />
        </YalinKart>
      </PanelSayfa>
    </main>
  );
}

/**
 * Hedefli gönderi (`createTargetedPost`). Kulüpte kitle kendi üyeleri (sabit tanım) ya da segment; segmentler org'un
 * etkinleri (en çok 100; tahminleri saklanan değer, sayım harcamaz). Şirkette "Duyuru yaz" sihirbazı hedefli kitle
 * seçili açılır (`renderCompanyCompose`, WEB-114).
 */
export async function renderTargetedPost(ctx: OrgContext): Promise<ReactNode> {
  if (ctx.kind === 'company') return renderCompanyCompose(ctx, 'targeted');
  const [t, events, segments] = await Promise.all([
    getTranslations('postsManage'),
    loadEventOptions(ctx),
    fetchMine<listSegmentsResponse>(getListSegmentsUrl(ctx.orgId, { limit: 100 })),
  ]);
  return (
    <main id="main">
      <PanelSayfa>
        <PanelBaslik>{t('targetedTitle')}</PanelBaslik>
        <YalinKart className="gap-4 [&>form]:mb-0">
          <CreateTargetedPostForm
            orgId={ctx.orgId}
            kind={ctx.kind}
            audience={{ definition: clubMembersDefinition(ctx.orgId) }}
            segments={segments.items.map((s) => ({
              value: s.segment_id,
              label: s.name,
              estimate: audienceEstimate(s.count),
            }))}
            events={events}
          />
        </YalinKart>
      </PanelSayfa>
    </main>
  );
}

/**
 * Şirketin "Duyuru yaz" sayfası (WEB-114 koro-design `duyuru-yaz.html`): `duyurular/yeni` herkese açık, `duyurular/hedefli`
 * hedefli kitle seçili açılır; ikisi de aynı üç adımlı sihirbaz (`CompanyCompose`). Kayıtlı kitleler org'un etkinleri
 * (en çok 100; tahminleri saklanan değer, sayım harcamaz), kalan hedefli gönderi/bildirim hakları Go'nun özetinden
 * (`listOrgEntitlements.available`; okunamazsa satır yok, karar Go'da). İncelemedeki şirket yayımlayamaz (bant).
 */
async function renderCompanyCompose(
  ctx: OrgContext,
  reach: 'public' | 'targeted',
): Promise<ReactNode> {
  const [t, segments, entitlements] = await Promise.all([
    getTranslations('company.compose'),
    fetchMine<listSegmentsResponse>(getListSegmentsUrl(ctx.orgId, { limit: 100 })),
    fetchMine<listOrgEntitlementsResponse>(getListOrgEntitlementsUrl(ctx.orgId, { limit: 1 }), {
      missing: [403],
    }),
  ]);
  const remaining = (feature: string) =>
    entitlements
      ? (entitlements.available.find((a) => a.feature === feature)?.remaining ?? 0)
      : undefined;
  return (
    <main id="main">
      <PanelSayfa>
        <PanelBaslik>{t('title')}</PanelBaslik>
        <CompanyCompose
          orgId={ctx.orgId}
          events={[]}
          segments={segments.items.map((s) => ({
            value: s.segment_id,
            label: s.name,
            estimate: audienceEstimate(s.count),
            definition: s.definition,
            ...(s.last_counted_at ? { countedAt: s.last_counted_at } : {}),
          }))}
          initialReach={reach}
          targetedPostRemaining={remaining('targeted_post')}
          targetedDispatchRemaining={remaining('targeted_dispatch')}
          pendingReview={ctx.org.status === 'pending_review'}
          admin={companyAdminHint(ctx.role)}
        />
      </PanelSayfa>
    </main>
  );
}

/**
 * Gönderi (BE-127 `getPostManage`): durum ve kitle, durum eylemleri (yayımla, sil/kaldır, bildir; listedekiyle aynı
 * `PostRowActions`), gönderim çekmecesi (`dispatch_id`; `?gonderim=<id>`, WEB-196), sayılar (`getPostStats`) ve
 * düzenleme (`updatePost`, `If-Match` = bu okumanın ETag'i). Kaldırılmış gönderi yalnız durumuyla görünür; düzenlenemeyen durumda form yok.
 */
export async function renderPost(
  params: Promise<{ locale: string; org: string; gonderi: string }>,
  search: SearchParams,
  kind: PanelKind,
): Promise<ReactNode> {
  const { ctx, post } = await openPostPage(params, kind);
  const actions = postActions(post.data);
  const body = actions.edit ? toRichBlocks(post.data.body_json) : [];
  const t = await getTranslations('postsManage');
  const title = post.data.title || t(`form.kinds.${post.data.kind}`);
  const postHref = ctx.paths.post(post.data.post_id);
  const [stats, events, drawer] = await Promise.all([
    actions.edit
      ? fetchMine<getPostStatsResponse>(getGetPostStatsUrl(post.data.post_id))
      : undefined,
    actions.edit ? loadEventOptions(ctx, post.data.event) : [],
    renderDispatchDrawer(ctx, search, {
      closeHref: postHref,
      post: { title, dispatchId: post.data.dispatch_id },
    }),
  ]);
  return (
    <main id="main">
      <PanelSayfa>
        <PanelBaslik
          sag={
            <Link className={buttonVariants({ variant: 'outline' })} href={ctx.paths.posts}>
              {t('backToList')}
            </Link>
          }
        >
          {title}
        </PanelBaslik>
        {drawer}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Badge variant={statusBadgeVariant(post.data.status)}>
            {t(`statuses.${post.data.status}`)}
          </Badge>
          <span>{t(`audienceKinds.${post.data.audience_kind}`)}</span>
          {stats ? <PostStats stats={stats} /> : null}
        </div>
        {post.data.reason_code ? (
          <p>
            {t('list.moderation')} · <code>{post.data.reason_code}</code>
          </p>
        ) : null}
        {actions.edit ? (
          <>
            {body.length > 0 ? (
              <section className="wrap-anywhere">
                <h2 className="sr-only">{t('form.body')}</h2>
                <RichText blocks={body} />
              </section>
            ) : null}
            {post.data.event ? <p>{post.data.event.title}</p> : null}
            <details>
              <summary className="cursor-pointer py-3 font-semibold text-primary">
                {t('editTitle')}
              </summary>
              <EditPostForm
                orgId={ctx.orgId}
                kind={kind}
                post={post.data}
                etag={post.etag}
                events={events}
              />
            </details>
          </>
        ) : null}
        <DispatchLink postHref={postHref} dispatchId={post.data.dispatch_id} />
        <PostRowActions
          orgId={ctx.orgId}
          kind={kind}
          post={toPostRow(post.data)}
          removedHref={ctx.paths.posts}
        />
      </PanelSayfa>
    </main>
  );
}
