import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { OrgActions } from '@/features/follows/components/org-actions';
import type { OrgView } from '@/features/orgs/view';
import { ExternalLink } from '@/features/public/components/external-link';
import { JsonLd } from '@/features/public/components/json-ld';
import { Paragraphs } from '@/features/public/components/paragraphs';
import { PublicImage } from '@/features/public/components/public-image';
import { companyPath } from '@/features/public/paths';

import { asSizeBand, companyJsonLd } from '../view';

/** Şirket sayfası (stilsiz semantik HTML). Sektör kodu serbest metin olduğu için (katalog yok) gösterilmez. */
export async function CompanyProfile({
  org,
  url,
  posts,
}: {
  org: OrgView;
  url: string;
  /** Duyurular bölümü (`OrgPostsSection`, WEB-035). */
  posts?: ReactNode;
}) {
  const t = await getTranslations();
  const band = asSizeBand(org.company?.sizeBand);
  const city = org.company?.hqCity ?? org.city;
  return (
    <main id="main">
      <JsonLd data={companyJsonLd(org, url)} />
      <article>
        <header>
          {org.logoUrl ? (
            <PublicImage src={org.logoUrl} alt={t('public.logoAlt', { name: org.name })} />
          ) : null}
          <h1>{org.name}</h1>
          {org.verified ? <p>{t('public.verified')}</p> : null}
        </header>
        {org.suspended ? <p role="status">{t('public.suspended')}</p> : null}
        <Paragraphs text={org.description} />

        <section aria-labelledby="company-details">
          <h2 id="company-details">{t('public.details')}</h2>
          <dl>
            {city ? (
              <>
                <dt>{t('companies.headquarters')}</dt>
                <dd>{city}</dd>
              </>
            ) : null}
            {band ? (
              <>
                <dt>{t('companies.size')}</dt>
                <dd>{t(`companies.sizeBands.${band}`)}</dd>
              </>
            ) : null}
            {org.followerCount !== null ? (
              <>
                <dt>{t('public.followersTitle')}</dt>
                <dd>{t('public.followers', { count: org.followerCount })}</dd>
              </>
            ) : null}
            {org.websiteUrl ? (
              <>
                <dt>{t('public.website')}</dt>
                <dd>
                  <ExternalLink href={org.websiteUrl}>{org.websiteUrl}</ExternalLink>
                </dd>
              </>
            ) : null}
          </dl>
        </section>

        {posts}

        {org.suspended ? null : (
          <footer>
            <OrgActions orgId={org.orgId} joinable={false} returnPath={companyPath(org.slug)} />
          </footer>
        )}
      </article>
    </main>
  );
}
