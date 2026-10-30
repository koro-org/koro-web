import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { CompanyProfile } from '@/features/companies/components/company-profile';
import { OrgPagePosts } from '@/features/feed/components/org-posts';
import { requirePublicOrg } from '@/features/orgs/resolve';
import { companyPath } from '@/features/public/paths';
import { absoluteUrl, publicPageMetadata, siteUrl } from '@/features/public/seo';
import { summarize } from '@/features/public/text';
import { initLocale } from '@/i18n/server';

type Props = { params: Promise<{ locale: string; slug: string }> };

/**
 * Public şirket sayfası (`getOrgBySlug`, önbellek `company:<slug>`). Yoksa 404, kulüp slug'ıysa kulübe 308. Duyurular
 * (WEB-035) cookie'siz, `company:<slug>` etiketiyle önbellekli (`OrgPagePosts`, WEB-040); tanıtım gönderileri anonim okumada Go'dan gelmez.
 */
async function resolveCompany(params: Props['params']) {
  const locale = await initLocale(params);
  const { slug } = await params;
  return { locale, org: await requirePublicOrg(slug, 'company', locale) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, org } = await resolveCompany(params);
  const t = await getTranslations({ locale });
  return publicPageMetadata({
    path: companyPath(org.slug),
    locale,
    title: org.name,
    description: summarize(org.description) ?? t('companies.metaDescription', { name: org.name }),
    siteName: t('common.appName'),
    ...(org.logoUrl ? { image: { url: org.logoUrl, kind: 'logo' as const } } : {}),
    indexable: !org.suspended,
  });
}

export default async function Page({ params }: Props) {
  const { locale, org } = await resolveCompany(params);
  return (
    <CompanyProfile
      org={org}
      url={absoluteUrl(companyPath(org.slug), locale, siteUrl())}
      posts={<OrgPagePosts org={org} />}
    />
  );
}
