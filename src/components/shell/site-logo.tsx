import { getTranslations } from 'next-intl/server';

import { KoroYatayLogo } from '@/components/koro/koro-isaret';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

/**
 * Koro yatay logosu (koro-design `assets/logo/koro-yatay-renkli.svg`; MARKA.md "Logo"): üst çubukta bir kez, ana
 * sayfaya bağlantı. Satır içi SVG (dış dosya ya da `<img>` yok; CSP ve mimari test); çizim istemci modülünde
 * (`KoroYatayLogo`, WEB-122: sunucuda çizilen SVG'nin çocukları akışta ertelenip CSP'ye takılan sarmalayıcıyla
 * gelebilir). En küçük genişlik 96 px (MARKA.md); bağlantının adı uygulama adı, SVG süs.
 */
export async function SiteLogo({ className }: { className?: string }) {
  const t = await getTranslations('site');
  return (
    <Link
      href="/"
      aria-label={t('home')}
      className={cn(
        'inline-flex min-h-11 shrink-0 items-center rounded-md text-foreground no-underline',
        className,
      )}
    >
      <KoroYatayLogo className="h-6.5 w-auto min-w-24" />
    </Link>
  );
}
