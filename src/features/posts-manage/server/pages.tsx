import 'server-only';

import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { actionBarClassName } from '@/components/ui/action-bar';
import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import { EntitlementAvailability } from '@/features/entitlements/components/availability';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, ORG_PAGE_SIZE, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import type { OrgContext } from '@/features/org/server/context';
import { audienceEstimate, clubMembersDefinition } from '@/features/outreach/estimate';
import { Pager } from '@/features/public/components/pager';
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
  getListSegmentsUrl,
  type listSegmentsResponse,
} from '@/lib/api/generated/endpoints/outreach/outreach';
import type { PanelKind } from '@/lib/routes';

import { DispatchLink } from '../components/dispatch-link';
import { ManagedPostList } from '../components/managed-post-list';
import { CreatePostForm, EditPostForm } from '../components/post-form';
import { PostRowActions } from '../components/post-row-actions';
import { PostStats } from '../components/post-stats';
import { CreateTargetedPostForm } from '../components/targeted-post-form';
import { POST_STATUSES, postActions, toPostRow } from '../post-status';
import { loadEventOptions, openPostPage } from './post';

/**
 * Gönderi/duyuru sayfaları (WEB-011 kulüp, WEB-052 şirket; aynı iskelet). Bileşen değil işlevdir: okumalar sayfanın
 * `guardOrgPage`'i içinde beklenir. Panele özgü olan yalnız hedefli gönderinin kitlesidir (kulüp: kendi üyeleri, 03 k16;
 * şirket: segment ya da tanım düzenleyicisi + `targeted_post`/`targeted_dispatch` hakları, BE-013). Gönderi kişisel veri
 * değil: imleç URL'de.
 */

/** Gönderiler (`listOrgPostsManage`): yeni/hedefli bağlantıları, durum süzgeci, satır eylemleri. */
export async function renderPostList(ctx: OrgContext, search: SearchParams): Promise<ReactNode> {
  const status = enumParam(search, STATUS_PARAM, POST_STATUSES);
  const cursor = readCursor(search[CURSOR_PARAM]);
  const [t, page] = await Promise.all([
    getTranslations('postsManage'),
    fetchMine<listOrgPostsManageResponse>(
      getListOrgPostsManageUrl(ctx.orgId, {
        limit: ORG_PAGE_SIZE,
        cursor,
        ...(status ? { status: [status] } : {}),
      }),
    ),
  ]);
  return (
    <main id="main">
      <h1>{t('list.title')}</h1>
      {ctx.kind === 'company' ? <p>{t('companyIntro')}</p> : null}
      <ul className={actionBarClassName}>
        <li>
          <Link className={buttonVariants({ variant: 'outline' })} href={ctx.paths.newPost}>
            {t('list.new')}
          </Link>
        </li>
        <li>
          <Link className={buttonVariants({ variant: 'outline' })} href={ctx.paths.newTargetedPost}>
            {t('list.newTargeted')}
          </Link>
        </li>
      </ul>
      <FilterNav
        label={t('list.statusFilter')}
        path={ctx.paths.posts}
        name={STATUS_PARAM}
        current={status}
        options={[
          { label: t('list.allStatuses') },
          ...POST_STATUSES.map((value) => ({ value, label: t(`statuses.${value}`) })),
        ]}
      />
      <ManagedPostList orgId={ctx.orgId} kind={ctx.kind} items={page.items} />
      <Pager
        path={ctx.paths.posts}
        nextCursor={page.next_cursor}
        query={status ? { [STATUS_PARAM]: status } : {}}
      />
    </main>
  );
}

/** Yeni gönderi (taslak; `createPost`). Kitle: herkese açık ya da takipçiler. */
export async function renderNewPost(ctx: OrgContext): Promise<ReactNode> {
  const [t, events] = await Promise.all([
    getTranslations('postsManage'),
    loadEventOptions(ctx.orgId),
  ]);
  return (
    <main id="main">
      <h1>{t('newTitle')}</h1>
      <p>{t('newIntro')}</p>
      {ctx.kind === 'company' ? <p>{t('companyCommercial')}</p> : null}
      <CreatePostForm orgId={ctx.orgId} kind={ctx.kind} events={events} />
    </main>
  );
}

/** Hedefli kitlenin hakları: yalnız şirkette (`targeted_post` taslakta, `targeted_dispatch` bildirimde; BE-013). */
const TARGETING_FEATURES = ['targeted_post', 'targeted_dispatch'] as const;

/**
 * Hedefli gönderi (`createTargetedPost`). Kitle: kulüpte kendi üyeleri (sabit tanım) ya da segment; şirkette segment
 * ya da formda tanımlanan kitle (`DefinitionFields`). Segmentler org'un etkinleri (en çok 100; tahminleri saklanan
 * değer, sayım harcamaz). Şirkette kalan haklar Go'nun özetinden (`listOrgEntitlements.available`) gösterilir; hak
 * yoksa Go 403 `entitlements.not_entitled` (çevrili).
 */
export async function renderTargetedPost(ctx: OrgContext): Promise<ReactNode> {
  const company = ctx.kind === 'company';
  const [t, events, segments, entitlements] = await Promise.all([
    getTranslations('postsManage'),
    loadEventOptions(ctx.orgId),
    fetchMine<listSegmentsResponse>(getListSegmentsUrl(ctx.orgId, { limit: 100 })),
    company
      ? fetchMine<listOrgEntitlementsResponse>(getListOrgEntitlementsUrl(ctx.orgId, { limit: 1 }))
      : undefined,
  ]);
  return (
    <main id="main">
      <h1>{t('targetedTitle')}</h1>
      <p>{t('targetedIntro')}</p>
      {entitlements ? (
        <>
          <p>{t('targetedCompanyNote')}</p>
          <EntitlementAvailability available={entitlements.available} only={TARGETING_FEATURES} />
          <p>
            <Link href={ctx.paths.offerings}>{t('buyTargeting')}</Link>
          </p>
        </>
      ) : null}
      <CreateTargetedPostForm
        orgId={ctx.orgId}
        kind={ctx.kind}
        audience={company ? { editable: true } : { definition: clubMembersDefinition(ctx.orgId) }}
        segments={segments.items.map((s) => ({
          value: s.segment_id,
          label: s.name,
          estimate: audienceEstimate(s.count),
        }))}
        events={events}
      />
    </main>
  );
}

/**
 * Gönderi (BE-127 `getPostManage`): durum ve kitle, durum eylemleri (yayımla, sil/kaldır, bildir; listedekiyle aynı
 * `PostRowActions`), dağıtım bağlantısı (`dispatch_id`), sayılar (`getPostStats`) ve düzenleme (`updatePost`,
 * `If-Match` = bu okumanın ETag'i). Kaldırılmış gönderi yalnız durumuyla görünür; düzenlenemeyen durumda form yok.
 */
export async function renderPost(
  params: Promise<{ locale: string; org: string; gonderi: string }>,
  kind: PanelKind,
): Promise<ReactNode> {
  const { ctx, post } = await openPostPage(params, kind);
  const actions = postActions(post.data);
  const [t, stats, events] = await Promise.all([
    getTranslations('postsManage'),
    actions.edit
      ? fetchMine<getPostStatsResponse>(getGetPostStatsUrl(post.data.post_id))
      : undefined,
    actions.edit ? loadEventOptions(ctx.orgId, post.data.event) : [],
  ]);
  return (
    <main id="main">
      <h1>{post.data.title || t(`form.kinds.${post.data.kind}`)}</h1>
      <p>
        <Link href={ctx.paths.posts}>{t('backToList')}</Link>
      </p>
      <DescriptionList>
        <dt>{t('list.status')}</dt>
        <dd>
          <Badge variant={statusBadgeVariant(post.data.status)}>
            {t(`statuses.${post.data.status}`)}
          </Badge>
        </dd>
        <dt>{t('list.audience')}</dt>
        <dd>{t(`audienceKinds.${post.data.audience_kind}`)}</dd>
        {post.data.reason_code ? (
          <>
            <dt>{t('list.moderation')}</dt>
            <dd>
              <code>{post.data.reason_code}</code>
            </dd>
          </>
        ) : null}
      </DescriptionList>
      <DispatchLink orgId={ctx.orgId} kind={kind} dispatchId={post.data.dispatch_id} />
      <PostRowActions
        orgId={ctx.orgId}
        kind={kind}
        post={toPostRow(post.data)}
        removedHref={ctx.paths.posts}
      />
      {stats ? <PostStats stats={stats} /> : null}
      {actions.edit ? (
        <SectionCard aria-labelledby="post-edit-title">
          <h2 id="post-edit-title">{t('editTitle')}</h2>
          <EditPostForm
            orgId={ctx.orgId}
            kind={kind}
            post={post.data}
            etag={post.etag}
            events={events}
          />
        </SectionCard>
      ) : null}
    </main>
  );
}
