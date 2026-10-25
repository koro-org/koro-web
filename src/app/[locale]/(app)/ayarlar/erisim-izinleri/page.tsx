import { getTranslations } from 'next-intl/server';

import { fetchMine } from '@/features/me/server/fetch';
import { AccessGrants, CompanyBlocks } from '@/features/kvkk/components/access-grants';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';
import {
  getListMyCompanyBlocksUrl,
  type listMyCompanyBlocksResponse,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import {
  getListMyAccessGrantsUrl,
  type listMyAccessGrantsResponse,
} from '@/lib/api/generated/endpoints/students/students';

export const generateMetadata = titleMetadata('settings.sections.accessGrants.title');

export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const [t, grants, blocks] = await Promise.all([
    getTranslations('settings'),
    fetchMine<listMyAccessGrantsResponse>(getListMyAccessGrantsUrl()),
    fetchMine<listMyCompanyBlocksResponse>(getListMyCompanyBlocksUrl()),
  ]);
  return (
    <main id="main">
      <h1>{t('sections.accessGrants.title')}</h1>
      <AccessGrants first={grants} />
      <CompanyBlocks first={blocks} />
    </main>
  );
}
