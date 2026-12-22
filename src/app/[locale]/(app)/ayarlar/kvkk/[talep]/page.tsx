import { getTranslations } from 'next-intl/server';

import { wholePage } from '@/components/shell/whole-page';
import { SettingsPage } from '@/features/settings/components/settings-page';
import { notFound } from 'next/navigation';

import { SectionCard } from '@/components/ui/card';
import { fetchMine } from '@/features/me/server/fetch';
import { DataRequestActions, DataRequestSummary } from '@/features/kvkk/components/data-requests';
import { Link } from '@/i18n/navigation';
import { initLocale } from '@/i18n/server';
import {
  type getMyDataRequestResponse,
  getGetMyDataRequestUrl,
} from '@/lib/api/generated/endpoints/kvkk/kvkk';
import { isUuid } from '@/lib/ids';
import { DATA_REQUESTS_PATH } from '@/lib/routes';

type Props = { params: Promise<{ locale: string; talep: string }> };

export async function generateMetadata({ params }: Props) {
  const locale = await initLocale(params);
  const t = await getTranslations({ locale, namespace: 'kvkk.requests' });
  return { title: t('detailTitle') };
}

/**
 * Veri talebinin ayrıntısı ve DPO'nun yanıtı. Biçimsiz kimlik için Go'ya gidilmez; başkasının talebi Go'da 404 →
 * sayfa yok.
 */
async function Page({ params }: Props) {
  const { talep } = await params;
  await initLocale(params);
  if (!isUuid(talep)) notFound();
  const [t, dsr] = await Promise.all([
    getTranslations('kvkk.requests'),
    fetchMine<getMyDataRequestResponse>(getGetMyDataRequestUrl(talep), { missing: [404] }),
  ]);
  if (!dsr) notFound();
  return (
    <SettingsPage title={t('detailTitle')}>
      <DataRequestSummary dsr={dsr} />
      {dsr.response_summary ? (
        <SectionCard aria-labelledby="dsr-response">
          <h2 id="dsr-response">{t('response')}</h2>
          <p>{dsr.response_summary}</p>
        </SectionCard>
      ) : null}
      {dsr.rejection_reason ? (
        <SectionCard aria-labelledby="dsr-rejection">
          <h2 id="dsr-rejection">{t('rejectionReason')}</h2>
          <p>{dsr.rejection_reason}</p>
        </SectionCard>
      ) : null}
      <DataRequestActions dsr={dsr} />
      <p>
        <Link href={DATA_REQUESTS_PATH}>{t('backLink')}</Link>
      </p>
    </SettingsPage>
  );
}

export default wholePage(Page);
