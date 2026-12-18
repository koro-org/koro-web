import 'server-only';

import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { EmptyState } from '@/components/ui/empty-state';
import { requirePublicOrg } from '@/features/orgs/resolve';
import type { OrgView } from '@/features/orgs/view';
import { BackLink } from '@/features/public/components/page-parts';
import { Pager } from '@/features/public/components/pager';
import { CURSOR_PARAM, orgPath, orgPostsPath, readCursor } from '@/features/public/paths';
import { publicPageMetadata } from '@/features/public/seo';
import { initLocale } from '@/i18n/server';
import type { PublicOrgKind } from '@/lib/cache-tags';

import { KindNav } from '../components/kind-nav';
import { PostSummaryList } from '../components/org-posts';
import { loadOrgPosts } from '../data';
import { KIND_PARAM, kindQuery, kindsOf, readKindFilter } from '../kinds';

export type OrgPostsPageProps = {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * Kulüp/şirket duyuru listesi (`/kulupler/<slug>/duyurular`, `/sirketler/<slug>/duyurular`; WEB-035). İki rota yalnız
 * türü verir. Okuma cookie'siz, kuruluş etiketiyle önbellekli (`loadOrgPosts`, WEB-040): yalnız public, ticari olmayan gönderiler. İmleç
 * `?sonraki=` (Go'nun opak `next_cursor`'ı); imleçli sayfa dizine girmez. Geçersiz imleç 404.
 * Tür sekmesi `?tur=` (WEB-084, örn. `firsat` = `kind=opportunity_call`): tür kümesi önbellek anahtarına girer,
 * süzgeçli sayfa noindex (kanonik süzgeçsiz liste), sonraki sayfa süzgeci taşır, sekme bağlantıları imleci düşürür.
 */
async function resolve(props: OrgPostsPageProps, kind: PublicOrgKind) {
  const locale = await initLocale(props.params);
  const { slug } = await props.params;
  const org = await requirePublicOrg(slug, kind, locale);
  const search = await props.searchParams;
  const cursor = readCursor(search[CURSOR_PARAM]);
  const filter = readKindFilter(search[KIND_PARAM]);
  return { locale, org, cursor, filter, path: orgPostsPath(org.kind, org.slug)! };
}

export async function orgPostsPageMetadata(
  props: OrgPostsPageProps,
  kind: PublicOrgKind,
): Promise<Metadata> {
  const { locale, org, cursor, filter, path } = await resolve(props, kind);
  const t = await getTranslations({ locale });
  return publicPageMetadata({
    path,
    locale,
    title: t('feed.orgPosts.pageTitle', { name: org.name }),
    description: t('feed.orgPosts.pageDescription', { name: org.name }),
    siteName: t('common.appName'),
    indexable: !cursor && !filter && !org.suspended,
  });
}

/**
 * `header`: kuruluşun kendi başlığı (şirket, WEB-112: `CompanyHeader` + "Duyurular" sekmesi); verilirse sayfanın `h1`'i
 * odur ve kuruluş bağlantısı + "<ad> duyuruları" başlığı çizilmez. Verilmezse (kulüp, D3) bu yalın baş.
 */
export async function renderOrgPostsPage(
  props: OrgPostsPageProps,
  kind: PublicOrgKind,
  header?: (org: OrgView) => Promise<ReactNode>,
) {
  const { org, cursor, filter, path } = await resolve(props, kind);
  const page = await loadOrgPosts(org, { cursor, kinds: kindsOf(filter) });
  if (!page) notFound();
  const t = await getTranslations('feed.orgPosts');
  return (
    <main id="main" className={header ? undefined : '-mt-3 sm:-mt-5'}>
      {header ? (
        <>
          {await header(org)}
          <h2 className="sr-only">{t('pageTitle', { name: org.name })}</h2>
        </>
      ) : (
        <>
          <BackLink href={orgPath(org.kind, org.slug)!}>{org.name}</BackLink>
          <h1>{t('pageTitle', { name: org.name })}</h1>
        </>
      )}
      <KindNav path={path} current={filter} />
      {page.items.length > 0 ? (
        <PostSummaryList items={page.items} headingLevel={header ? 3 : 2} />
      ) : (
        <EmptyState title={t(filter ? 'emptyKind' : 'empty')} />
      )}
      <Pager path={path} nextCursor={page.nextCursor} query={kindQuery(filter)} />
    </main>
  );
}
