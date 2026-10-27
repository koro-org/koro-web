import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { InvitationAccept } from '@/features/invitations/components/invitation-accept';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';
import { hasSessionCookie } from '@/lib/api/server';

export const generateMetadata = titleMetadata('invitations.title');

/**
 * Org davetinin kabulü (WEB-034; e-posta bağlantısı `/invitations/accept#token=…` → buraya 307, parça korunur).
 * Korumalı önek değildir: oturumsuz okur giriş formunu bu sayfada görür (belirteç adreste kalır). Oturum cookie'si
 * istek başına okunur (önbellek dışı delik); geçerliliğine Go karar verir (401 → giriş formu).
 */
export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const t = await getTranslations('invitations');
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <Suspense fallback={null}>
        <Viewer />
      </Suspense>
    </main>
  );
}

async function Viewer() {
  return <InvitationAccept signedIn={await hasSessionCookie()} />;
}
