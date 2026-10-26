import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { fetchMineVersioned } from '@/features/me/server/fetch';
import { OfferingActions } from '@/features/offerings/components/offering-actions';
import { OfferingDetails } from '@/features/offerings/components/offering-details';
import { EditOfferingForm } from '@/features/offerings/components/offering-form';
import { loadOfferingChoices } from '@/features/offerings/server/choices';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  getGetOfferingUrl,
  type getOfferingResponse,
} from '@/lib/api/generated/endpoints/catalog/catalog';
import { isUuid } from '@/lib/ids';

export const generateMetadata = orgTitle('offering');

/**
 * Teklif ayrıntısı (`getOffering` + ETag; WEB-012): onay durumu, eylemler (onaya gönder, iptal) ve taslaksa düzenleme
 * (`updateOffering`, `If-Match`). Başka org'un teklifi bu panelde 404 (adres tutarlılığı; yetki Go'da).
 */
export default async function Page({ params }: OrgRouteParams<{ teklif: string }>) {
  const ctx = await openOrgPage(params, 'club');
  const { teklif } = await params;
  if (!isUuid(teklif)) notFound();
  return guardOrgPage(async () => {
    const [t, found] = await Promise.all([
      getTranslations('offerings'),
      fetchMineVersioned<getOfferingResponse>(getGetOfferingUrl(teklif), { missing: [404] }),
    ]);
    if (!found || found.data.seller.org_id !== ctx.orgId) notFound();
    const offering = found.data;
    const choices = offering.status === 'draft' ? await loadOfferingChoices(ctx) : null;
    return (
      <main id="main">
        <h1>{offering.title}</h1>
        <OfferingDetails offering={offering} />
        <OfferingActions
          offeringId={offering.offering_id}
          title={offering.title}
          status={offering.status}
        />
        {choices ? (
          <section aria-labelledby="offering-edit-title">
            <h2 id="offering-edit-title">{t('form.editTitle')}</h2>
            <EditOfferingForm offering={offering} etag={found.etag} choices={choices} />
          </section>
        ) : (
          <p>{t('form.readOnly')}</p>
        )}
      </main>
    );
  });
}
