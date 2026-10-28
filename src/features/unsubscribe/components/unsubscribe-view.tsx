import { useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';
import { CONSENTS_PATH } from '@/lib/routes';

import type { UnsubscribeLinkState } from '../server/load';
import { UnsubscribeConfirm } from './unsubscribe-confirm';

/**
 * Abonelikten çıkma sayfasının gövdesi (sunucuda çizilir; düğme istemci bileşeni). Geçerli bağlantıda amaç + düğme;
 * geçersiz bağlantıda her neden için aynı tek ileti + hesaptan çıkma yolu; Go'ya ulaşılamazsa yeniden deneme iletisi.
 * Alıcı ya da rıza durumu hiçbir durumda gösterilmez.
 */
export function UnsubscribeView({ link, token }: { link: UnsubscribeLinkState; token: string }) {
  const t = useTranslations('unsubscribe');
  switch (link.state) {
    case 'ready':
      return <UnsubscribeConfirm token={token} purpose={link.purpose} />;
    case 'invalid':
      return (
        <>
          <p>{t('invalid')}</p>
          <p>
            {t('invalidHelp')} <Link href={CONSENTS_PATH}>{t('consentsLink')}</Link>
          </p>
        </>
      );
    case 'unavailable':
      return <p>{t('unavailable')}</p>;
  }
}
