import { getTranslations } from 'next-intl/server';

import { wholePage } from '@/components/shell/whole-page';
import { getCurrentUser } from '@/features/auth/server/current-user';
import { DataRequestSheet } from '@/features/kvkk/components/data-request-sheet';
import { DataRequestList } from '@/features/kvkk/components/data-requests';
import { fetchMine } from '@/features/me/server/fetch';
import { SettingsPage } from '@/features/settings/components/settings-page';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';
import {
  getListMyDataRequestsUrl,
  type listMyDataRequestsResponse,
} from '@/lib/api/generated/endpoints/kvkk/kvkk';
import { ERASURE_REQUEST_PARAM, ERASURE_REQUEST_VALUE } from '@/lib/routes';

export const generateMetadata = titleMetadata('settings.sections.kvkk.title');

/**
 * Ayarlar › Kişisel veriler (koro-design B27, WEB-111; KVKK md. 11): sağ üstte "Talep oluştur" (sheet), altında
 * "KVKK taleplerim" (yoksa "Henüz talebin yok."). Ekranda "başvuru" yerine "talep" (NOTLAR §6.2). İşlev aynı: tür +
 * ayrıntı, silmede yeniden kimlik doğrulama, her türden tek açık talep (Go 409).
 */
async function Page({
  params,
  searchParams,
}: LocaleParams & { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await initLocale(params);
  const [t, me, requests, search] = await Promise.all([
    getTranslations('settings'),
    getCurrentUser(),
    fetchMine<listMyDataRequestsResponse>(getListMyDataRequestsUrl()),
    searchParams,
  ]);
  return (
    <SettingsPage title={t('sections.kvkk.title')}>
      <div className="flex justify-end">
        <DataRequestSheet
          mfaEnabled={me.mfa_enabled}
          erasure={search[ERASURE_REQUEST_PARAM] === ERASURE_REQUEST_VALUE}
        />
      </div>
      <DataRequestList first={requests} />
    </SettingsPage>
  );
}

export default wholePage(Page);
