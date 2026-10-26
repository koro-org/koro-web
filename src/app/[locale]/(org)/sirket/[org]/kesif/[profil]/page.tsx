import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { companyTitle } from '@/features/company/metadata';
import { ContactRequestForm } from '@/features/contact-requests/components/contact-request-form';
import { isAnonId } from '@/features/discovery/anon-id';
import { AnonProfile } from '@/features/discovery/components/anon-profile';
import { fetchMine } from '@/features/me/server/fetch';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { Link } from '@/i18n/navigation';
import {
  getGetDiscoveryProfileUrl,
  type getDiscoveryProfileResponse,
} from '@/lib/api/generated/endpoints/discovery/discovery';

export const generateMetadata = companyTitle('discoveryProfile');

/**
 * Takma adlı profil (WEB-013; `getDiscoveryProfile`): yolda yalnız şirketin takma adı (kimlik değil). Sunucuda
 * önbelleksiz; her okuma Go'da denetlenir. Başka şirketin takma adı ya da artık keşfedilemeyen öğrenci 404.
 */
export default async function Page({ params }: OrgRouteParams<{ profil: string }>) {
  const ctx = await openOrgPage(params, 'company');
  const { profil } = await params;
  if (!isAnonId(profil)) notFound();
  return guardOrgPage(async () => {
    const [t, profile] = await Promise.all([
      getTranslations('discovery'),
      fetchMine<getDiscoveryProfileResponse>(getGetDiscoveryProfileUrl(ctx.orgId, profil)),
    ]);
    return (
      <main id="main">
        <p>
          <Link href={ctx.paths.company.discovery}>{t('back')}</Link>
        </p>
        <AnonProfile profile={profile} headingLevel={1} />
        {ctx.management ? <ContactRequestForm orgId={ctx.orgId} anonId={profile.anon_id} /> : null}
      </main>
    );
  });
}
