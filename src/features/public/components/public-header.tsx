import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PathNav } from '@/components/path-nav';
import { SiteHeader } from '@/components/shell/site-header';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { hasSessionCookie } from '@/lib/api/server';
import { DASHBOARD_PATH, LOGIN_PATH, REGISTER_PATH } from '@/lib/routes';

import { CLUBS_PATH, COMPANIES_PATH, EVENTS_PATH, UNIVERSITIES_PATH } from '../paths';

/**
 * Public kabuğun üst çubuğu (WEB-048): keşif bağlantıları (kulüpler, etkinlikler, şirketler, üniversiteler) ve hesap bağlantıları.
 * Oturum cookie'si varsa "Panelim", yoksa giriş + kayıt (`hasSessionCookie`: iyimser ipucu, önbellek dışı
 * `<Suspense>` deliği; kişisel veri okunmaz).
 */
export async function PublicHeader() {
  const t = await getTranslations('shell.public');
  return (
    <SiteHeader
      nav={
        <PathNav
          label={t('navLabel')}
          variant="header"
          items={[
            { href: CLUBS_PATH, label: t('clubs') },
            { href: EVENTS_PATH, label: t('events') },
            { href: COMPANIES_PATH, label: t('companies') },
            { href: UNIVERSITIES_PATH, label: t('universities') },
          ]}
        />
      }
      end={
        <Suspense fallback={null}>
          <AccountLinks />
        </Suspense>
      }
    />
  );
}

async function AccountLinks() {
  const [signedIn, t] = await Promise.all([hasSessionCookie(), getTranslations('shell.public')]);
  if (signedIn) {
    return (
      <Link href={DASHBOARD_PATH} className={buttonVariants({ variant: 'default' })}>
        {t('myPanel')}
      </Link>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Link href={LOGIN_PATH} className={buttonVariants({ variant: 'outline' })}>
        {t('signIn')}
      </Link>
      <Link href={REGISTER_PATH} className={buttonVariants({ variant: 'default' })}>
        {t('register')}
      </Link>
    </div>
  );
}
