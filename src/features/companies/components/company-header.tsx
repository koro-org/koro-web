import { ArrowLeftIcon } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { unstable_rethrow } from 'next/navigation';

import { KulupBasligi } from '@/components/koro/kulup-basligi';
import { LinkTabs } from '@/components/ui/link-tabs';
import { Notice } from '@/components/ui/notice';
import { OrgActions } from '@/features/follows/components/org-actions';
import type { OrgView } from '@/features/orgs/view';
import { COMPANIES_PATH, companyPath, orgPostsPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';

import { loadCompanySectors } from '../data';
import { sectorName } from '../sectors';

export type CompanyTab = 'about' | 'posts';

/** Şirketin şehri: merkez (şirket alanı) yoksa org şehri. */
export const companyCity = (org: OrgView) => org.company?.hqCity ?? org.city;

/** Sektör adı başlıkta ikincil bilgidir: katalog okunamazsa sayfa düşmez, ad yazılmaz. */
async function companySector(code: string | undefined): Promise<string | undefined> {
  if (!code) return undefined;
  try {
    return sectorName(await loadCompanySectors(await getLocale()), code);
  } catch (error) {
    unstable_rethrow(error);
    return undefined;
  }
}

/**
 * Şirket sayfalarının ortak başı (koro-design S1 B30 `durum=detay|takipte`; WEB-112): "← Şirketler", kulüp
 * başlığıyla aynı `KulupBasligi` (kapak bandı, amblem, tek `h1` + doğrulama tiki, "Sektör · Şehir"),
 * "Takip et" (birincil; ikinciller `⋯`) ve sekmeler: Hakkında (şirket sayfası) · Duyurular (mevcut `/duyurular` rotası; kulüp sayfasıyla
 * aynı bağlantı sekmesi deseni, JS'siz). Askıdaki şirkette eylem yok, durum uyarısı başlığın altında.
 */
export async function CompanyHeader({ org, tab }: { org: OrgView; tab: CompanyTab }) {
  const [t, tPublic] = await Promise.all([getTranslations('companies'), getTranslations('public')]);
  const sector = await companySector(org.company?.sectorCode);
  const path = companyPath(org.slug);
  const postsPath = orgPostsPath(org.kind, org.slug);
  return (
    <>
      <p className="my-3">
        <Link
          href={COMPANIES_PATH}
          className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-foreground no-underline hover:underline"
        >
          <ArrowLeftIcon aria-hidden="true" className="size-[18px]" />
          {t('listTitle')}
        </Link>
      </p>
      <KulupBasligi
        data={{
          id: org.orgId,
          name: org.name,
          ...(org.logoUrl ? { logoUrl: org.logoUrl } : {}),
          verified: org.verified,
          verifiedLabel: tPublic('verified'),
          meta: [sector, companyCity(org)],
        }}
        actions={
          org.suspended ? undefined : (
            <OrgActions orgId={org.orgId} joinable={false} returnPath={path} layout="header" />
          )
        }
        tabs={
          <LinkTabs
            label={t('tabs.label')}
            value={tab}
            className="mb-0"
            items={[
              { value: 'about', href: path, label: t('tabs.about') },
              ...(postsPath ? [{ value: 'posts', href: postsPath, label: t('tabs.posts') }] : []),
            ]}
          />
        }
      />
      {org.suspended ? (
        <Notice role="status" variant="warning" className="mb-6">
          {tPublic('suspended')}
        </Notice>
      ) : null}
    </>
  );
}
