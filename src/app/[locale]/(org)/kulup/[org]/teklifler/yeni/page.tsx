import { getTranslations } from 'next-intl/server';

import { CreateOfferingForm } from '@/features/offerings/components/offering-form';
import { loadOfferingChoices } from '@/features/offerings/server/choices';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';

export const generateMetadata = orgTitle('newOffering');

/** Yeni teklif (taslak; `createOffering`, WEB-012). Hizmet, alacaklı ve etkinlik seçenekleri Go'dan. */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const [t, choices] = await Promise.all([
      getTranslations('offerings'),
      loadOfferingChoices(ctx),
    ]);
    return (
      <main id="main">
        <h1>{t('form.newTitle')}</h1>
        <p>{t('form.intro')}</p>
        {choices.services.length === 0 ? <p>{t('form.noServices')}</p> : null}
        <CreateOfferingForm orgId={ctx.orgId} kind={ctx.kind} choices={choices} />
      </main>
    );
  });
}
