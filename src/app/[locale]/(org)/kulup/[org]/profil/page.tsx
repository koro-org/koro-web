import { getTranslations } from 'next-intl/server';

import { Ikincil, KartAkisi, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { ClubCatalogForm } from '@/features/club/components/club-catalog-form';
import { SensitivityRequestForm } from '@/features/club/components/sensitivity-request-form';
import { loadClub } from '@/features/club/server/club';
import { OrgDangerZone } from '@/features/org/components/org-danger-zone';
import { OrgProfileEditor } from '@/features/org/components/org-profile-editor';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { publicMediaUrl } from '@/features/public/media';
import { serverEnv } from '@/lib/env';

export const generateMetadata = orgTitle('profile');

/**
 * Kulüp profili (WEB-010): org profili (`updateOrg`, `getOrg` ETag'i), katalog bilgisi (`updateClub`, `getClub`
 * ETag'i), hassas bayrak talebi ve tehlikeli bölge. İki ayrı kaynak, iki ayrı sürüm: biri kaydedilince öteki bayatlamaz.
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const [t, club] = await Promise.all([getTranslations('club.profile'), loadClub(ctx.orgId)]);
    const logoUrl = publicMediaUrl(ctx.org.logo_public_url, serverEnv().KORO_PUBLIC_MEDIA_ORIGIN);
    return (
      <main id="main">
        <PanelSayfa>
          <PanelBaslik>{t('title')}</PanelBaslik>
          <KartAkisi className="*:my-0">
            <OrgProfileEditor
              orgId={ctx.orgId}
              org={{
                name: ctx.org.name,
                description: ctx.org.description,
                city: ctx.org.city,
                website_url: ctx.org.website_url,
              }}
              logoUrl={logoUrl}
              etag={ctx.etag}
            />
            <ClubCatalogForm
              club={{
                club_id: club.data.club_id,
                category: club.data.category,
                join_policy: club.data.join_policy,
                founded_year: club.data.founded_year,
                social_links: club.data.social_links,
              }}
              etag={club.etag}
            />
            {club.data.membership_private ? (
              <Ikincil>{t('sensitiveNote')}</Ikincil>
            ) : (
              <SensitivityRequestForm clubId={ctx.orgId} />
            )}
            <OrgDangerZone ctx={ctx} />
          </KartAkisi>
        </PanelSayfa>
      </main>
    );
  });
}
