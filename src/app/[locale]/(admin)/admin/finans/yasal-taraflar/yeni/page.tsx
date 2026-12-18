import { getTranslations } from 'next-intl/server';

import { LinkRow } from '@/components/ui/link-row';
import { CreatePartyForm } from '@/features/admin/finance/legal-parties/components/party-forms';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { Link } from '@/i18n/navigation';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('newLegalParty');

/** Yeni alacaklı ya da Koro hukuki tarafı (WEB-017; okuma yok, oluşturma Go'nun kararı). */
export default async function Page({ params }: AdminRouteParams) {
  await openAdminPage(params);
  const t = await getTranslations('admin.finance.legalParties');
  return (
    <main id="main">
      <LinkRow>
        <Link href={ADMIN_PATHS.finance.legalParties}>{t('back')}</Link>
      </LinkRow>
      <h1>{t('newTitle')}</h1>
      <p>{t('newIntro')}</p>
      <CreatePartyForm />
    </main>
  );
}
