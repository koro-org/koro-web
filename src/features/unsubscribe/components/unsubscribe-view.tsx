import { useTranslations } from 'next-intl';

import { buttonVariants } from '@/components/ui/button';
import { HesapDurumu } from '@/features/auth/components/hesap';
import { Link } from '@/i18n/navigation';
import { UNSUBSCRIBE_PATH } from '@/lib/routes';

import type { UnsubscribeLinkState } from '../server/load';
import { UnsubscribeConfirm } from './unsubscribe-confirm';

/**
 * Abonelikten çıkma sayfasının gövdesi (koro-design B32; sunucuda çizilir, düğme istemci bileşeni). Geçerli bağlantıda
 * amaç + düğme; geçersiz bağlantıda her neden için aynı tek ileti + hesaptan çıkma yolu; Go'ya ulaşılamazsa yeniden
 * deneme (aynı adres yeniden açılır, GET yan etkisiz). Alıcı ya da rıza durumu hiçbir durumda gösterilmez.
 */
export function UnsubscribeView({ link, token }: { link: UnsubscribeLinkState; token: string }) {
  const t = useTranslations('unsubscribe');
  const home = (
    <Link href="/" className={buttonVariants({ variant: 'secondary', className: 'w-full' })}>
      {t('homeLink')}
    </Link>
  );
  switch (link.state) {
    case 'ready':
      return <UnsubscribeConfirm token={token} purpose={link.purpose} />;
    case 'invalid':
      return (
        <HesapDurumu icon="hata" tone="hata" title={t('invalid')} action={home}>
          {t('invalidHelp')}
        </HesapDurumu>
      );
    case 'unavailable':
      return (
        <HesapDurumu
          icon="hata"
          tone="hata"
          title={t('unavailableTitle')}
          action={
            <Link
              href={`${UNSUBSCRIBE_PATH}/${encodeURIComponent(token)}`}
              prefetch={false}
              className={buttonVariants({ className: 'w-full' })}
            >
              {t('retry')}
            </Link>
          }
        >
          {t('unavailable')}
        </HesapDurumu>
      );
  }
}
