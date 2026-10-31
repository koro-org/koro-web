import 'server-only';

import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { EmptyState } from '@/components/ui/empty-state';
import { requirePublicOrg } from '@/features/orgs/resolve';
import { Pager } from '@/features/public/components/pager';
import { CURSOR_PARAM, orgPath, orgPostsPath, readCursor } from '@/features/public/paths';
import { publicPageMetadata } from '@/features/public/seo';
import { Link } from '@/i18n/navigation';
import { initLocale } from '@/i18n/server';
import type { PublicOrgKind } from '@/lib/cache-tags';

import { PostSummaryList } from '../components/org-posts';
import { loadOrgPosts } from '../data';

export type OrgPostsPageProps = {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * Kulüp/şirket duyuru listesi (`/kulupler/<slug>/duyurular`, `/sirketler/<slug>/duyurular`; WEB-035). İki rota yalnız
 * türü verir. Okuma cookie'siz, kuruluş etiketiyle önbellekli (`loadOrgPosts`, WEB-040): yalnız public, ticari olmayan gönderiler. İmleç
 * `?sonraki=` (Go'nun opak `next_cursor`'ı); imleçli sayfa dizine girmez. Geçersiz imleç 404.
 */
async function resolve(props: OrgPostsPageProps, kind: PublicOrgKind) {
  const locale = await initLocale(props.params);
  const { slug } = await props.params;
  const org = await requirePublicOrg(slug, kind, locale);
  const cursor = readCursor((await props.searchParams)[CURSOR_PARAM]);
  return { locale, org, cursor, path: orgPostsPath(org.kind, org.slug)! };
}

export async function orgPostsPageMetadata(
  props: OrgPostsPageProps,
  kind: PublicOrgKind,
): Promise<Metadata> {
  const { locale, org, cursor, path } = await resolve(props, kind);
  const t = await getTranslations({ locale });
  return publicPageMetadata({
    path,
    locale,
    title: t('feed.orgPosts.pageTitle', { name: org.name }),
    description: t('feed.orgPosts.pageDescription', { name: org.name }),
    siteName: t('common.appName'),
    indexable: !cursor && !org.suspended,
  });
}

export async function renderOrgPostsPage(props: OrgPostsPageProps, kind: PublicOrgKind) {
  const { org, cursor, path } = await resolve(props, kind);
  const page = await loadOrgPosts(org, { cursor });
  if (!page) notFound();
  const t = await getTranslations('feed.orgPosts');
  return (
    <main id="main">
      <p className="mb-2 text-sm">
        <Link href={orgPath(org.kind, org.slug)!}>{org.name}</Link>
      </p>
      <h1>{t('pageTitle', { name: org.name })}</h1>
      {page.items.length > 0 ? (
        <PostSummaryList items={page.items} headingLevel={2} />
      ) : (
        <EmptyState title={t('empty')} />
      )}
      <Pager path={path} nextCursor={page.nextCursor} />
    </main>
  );
}
