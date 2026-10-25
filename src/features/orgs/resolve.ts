import 'server-only';

import { notFound } from 'next/navigation';

import { permanentRedirect } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { isOrgSlug, orgPath } from '@/features/public/paths';
import type { PublicOrgKind } from '@/lib/cache-tags';

import { loadOrgBySlug } from './data';
import type { OrgView } from './view';

/**
 * Sayfa ve `generateMetadata` başında: slug'ı doğrular ve org'u çözer. Yoksa gerçek 404 (`notFound`); başka
 * türün slug'ıysa (ör. `/kulupler/<şirket>`) o türün sayfasına 308. Önbellekli yükleyici iki çağrıda bir kez gider.
 */
export async function requirePublicOrg(
  slug: string,
  kind: PublicOrgKind,
  locale: Locale,
): Promise<OrgView> {
  if (!isOrgSlug(slug)) notFound();
  const org = await loadOrgBySlug(slug);
  if (!org) notFound();
  if (org.kind !== kind) {
    const path = orgPath(org.kind, org.slug);
    if (path) permanentRedirect({ href: path, locale });
    notFound();
  }
  return org;
}
