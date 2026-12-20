import { useTranslations } from 'next-intl';
import { Suspense } from 'react';

import { ExternalLink } from '@/features/public/components/external-link';
import { safeExternalUrl } from '@/features/public/text';
import { hasSessionCookie } from '@/lib/api/server';

import { loadViewerOnlineUrl } from '../server/viewer';

/**
 * Çevrim içi etkinliğin "Çevrim içi" satırı (WEB-175 K01). Toplantı adresi yalnız Go onu verdiyse (onaylı katılımcı,
 * yönetici) ve güvenli bir `http(s)` adresiyse "Çevrim içi katıl" bağlantısı olur; yoksa "bağlantı kayıttan sonra".
 * Public sayfada bu satır önbellek dışı `<Suspense>` deliğidir (`OnlineJoin`): adres önbelleğe ve paylaşıma karışmaz.
 */
export function OnlineJoinLink({ url }: { url?: string }) {
  const t = useTranslations('events.detail');
  const safe = safeExternalUrl(url);
  return safe ? (
    <ExternalLink href={safe}>{t('onlineJoin')}</ExternalLink>
  ) : (
    <>{t('onlineAfterRegistration')}</>
  );
}

export function OnlineJoin({ eventId }: { eventId: string }) {
  return (
    <Suspense fallback={<OnlineJoinLink />}>
      <ViewerOnlineJoin eventId={eventId} />
    </Suspense>
  );
}

async function ViewerOnlineJoin({ eventId }: { eventId: string }) {
  const url = (await hasSessionCookie()) ? await loadViewerOnlineUrl(eventId) : undefined;
  return <OnlineJoinLink url={url} />;
}
