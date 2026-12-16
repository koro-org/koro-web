import { getTranslations } from 'next-intl/server';

import { HataAramasi } from '@/components/koro/hata-aramasi';
import { HataSayfasi } from '@/components/koro/hata-sayfasi';
import { SiteFooter } from '@/components/shell/site-footer';
import { buttonVariants } from '@/components/ui/button';
import { PublicBottomBar, PublicHeader } from '@/features/public/components/public-header';
import { Link } from '@/i18n/navigation';

/**
 * 404 (koro-design B33 `hata.html` `durum=bulunamadi`, WEB-107): site kabuğu (oturuma göre üst çubuk, altbilgi, alt
 * çubuk) + kırpmalı kutu, arama ve "Ana sayfaya dön". `notFound()` hangi gruptan gelirse gelsin bu sınır çizer
 * (grup düzenleri 404'te çizilmez; kabuk burada kurulur).
 */
export default async function NotFound() {
  const t = await getTranslations('errorPages');
  return (
    <>
      <PublicHeader />
      <main id="main" className="koro-kap flex-1">
        <HataSayfasi kind="bulunamadi" title={t('notFound.title')} body={t('notFound.body')}>
          <HataAramasi />
          <Link href="/" className={buttonVariants({ size: 'sm' })}>
            {t('home')}
          </Link>
        </HataSayfasi>
      </main>
      <SiteFooter />
      <PublicBottomBar />
    </>
  );
}
