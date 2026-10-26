import { getTranslations } from 'next-intl/server';

import { OrgDangerZone } from '@/features/org/components/org-danger-zone';
import { OrgProfileEditor } from '@/features/org/components/org-profile-editor';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { publicMediaUrl } from '@/features/public/media';
import { serverEnv } from '@/lib/env';

export const generateMetadata = orgTitle('profile');

/**
 * Üniversite profili (WEB-014; WEB-010 bileşenleri): org profili (`updateOrg`, `getOrg` ETag'i; temsilci S·k-cs) ve
 * tehlikeli bölge (kapatma yalnız platform yöneticisinde). Katalog bilgisi (YÖK kodu, fakülteler, e-posta alan adları)
 * yalnız platform yöneticisinin yönetim uçlarındadır (`directory.university.manage`).
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'university');
  return guardOrgPage(async () => {
    const t = await getTranslations('university.profile');
    const logoUrl = publicMediaUrl(ctx.org.logo_public_url, serverEnv().KORO_PUBLIC_MEDIA_ORIGIN);
    return (
      <main id="main">
        <h1>{t('title')}</h1>
        <p>{t('catalogNote')}</p>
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
        <OrgDangerZone ctx={ctx} />
      </main>
    );
  });
}
