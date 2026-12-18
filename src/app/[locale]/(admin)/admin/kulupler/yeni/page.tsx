import { getLocale, getTranslations } from 'next-intl/server';

import { LinkRow } from '@/components/ui/link-row';
import { adminTitle } from '@/features/admin/metadata';
import { CreateClubForm } from '@/features/admin/orgs/components/create-club-form';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { loadUniversityCatalog } from '@/features/profile/catalog';
import type { Locale } from '@/i18n/routing';
import { Link } from '@/i18n/navigation';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('newClub');

/** Kataloğa kulüp ekle (WEB-015; `adminCreateClub`). Üniversite seçenekleri public dizinden. */
export default async function Page({ params }: AdminRouteParams) {
  await openAdminPage(params);
  const locale = (await getLocale()) as Locale;
  const [t, universities] = await Promise.all([
    getTranslations('admin.orgs.newClub'),
    loadUniversityCatalog(locale),
  ]);
  return (
    <main id="main">
      <LinkRow>
        <Link href={ADMIN_PATHS.orgs}>{t('back')}</Link>
      </LinkRow>
      <h1>{t('title')}</h1>
      <p>{t('intro')}</p>
      <CreateClubForm
        universities={universities.map((u) => ({ value: u.universityId, label: u.name }))}
      />
    </main>
  );
}
