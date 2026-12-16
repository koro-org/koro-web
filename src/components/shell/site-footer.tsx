import { getTranslations } from 'next-intl/server';

import { KoroIsaret } from '@/components/koro/koro-isaret';
import { DISCLOSURE_PATH } from '@/features/disclosure/view';
import { LEGAL_PATHS } from '@/features/legal/paths';
import { PRODUCTS_PATH } from '@/features/products/view';
import { CLUBS_PATH, UNIVERSITIES_PATH } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import { COMPANY_CREATE_PATH, SOURCES_PATH } from '@/lib/routes';
import { cn } from '@/lib/utils';

type FooterLink = { href: string; label: string };

/**
 * Altbilgi (koro-design S1 `koro-altbilgi`, WEB-107). `full` (ana site ve öğrenci alanı): açık mavi bant, solda işaret
 * (tam logo yalnız üst çubukta) ve tek cümle, sağda iki başlıklı bağlantı grubu: "Koro" (Kulüpler/Şirketler/
 * Üniversiteler için, Ürünlerimiz) ve "Bilgi" (Kaynaklar, Aydınlatma metni, Kullanım koşulları, Güvenlik). "… için"
 * sayfasının (B34) rotası yok (Q-98: yeni rota açılmaz): bağlantılar o kitlenin bugünkü girişine gider (kulüp listesi,
 * şirket başvurusu, üniversite listesi; WEB-112 değiştirebilir). `legal` (giriş/kayıt/e-posta kabuğu; koro-design
 * `koro-hesap__alt`): yalnız "Hukuki bağlantılar" (Aydınlatma metni, Kullanım koşulları, Güvenlik). Panel
 * kabuklarında altbilgi yok.
 */
export async function SiteFooter({ variant = 'full' }: { variant?: 'full' | 'legal' } = {}) {
  const [t, tLegal] = await Promise.all([getTranslations('footer'), getTranslations('legal')]);
  const legal: FooterLink[] = [
    { href: LEGAL_PATHS.privacy_notice, label: tLegal('privacy_notice.title') },
    { href: LEGAL_PATHS.terms_of_use, label: tLegal('terms_of_use.title') },
    { href: DISCLOSURE_PATH, label: t('security') },
  ];
  if (variant === 'legal') {
    return (
      <footer className="mt-8 bg-muted px-(--kenar) pt-6 pb-8 text-foreground">
        <nav aria-label={t('legalLabel')}>
          <FooterList links={legal} className="flex flex-wrap justify-center gap-x-6" />
        </nav>
      </footer>
    );
  }
  const groups: { id: string; title: string; links: FooterLink[] }[] = [
    {
      id: 'altbilgi-koro',
      title: t('koro'),
      links: [
        { href: CLUBS_PATH, label: t('forClubs') },
        { href: COMPANY_CREATE_PATH, label: t('forCompanies') },
        { href: UNIVERSITIES_PATH, label: t('forUniversities') },
        { href: PRODUCTS_PATH, label: t('products') },
      ],
    },
    {
      id: 'altbilgi-bilgi',
      title: t('info'),
      links: [{ href: SOURCES_PATH, label: t('resources') }, ...legal],
    },
  ];
  return (
    <footer className="mt-16 bg-muted py-12 text-foreground">
      <div className="grid koro-kap grid-cols-1 gap-8 sm:grid-cols-[2fr_1fr_1fr]">
        <div className="flex flex-col gap-3">
          <KoroIsaret tone="logo" className="h-8 w-auto" />
          <p className="m-0 max-w-70 text-[15px] leading-[22px] text-muted-foreground">
            {t('slogan')}
          </p>
        </div>
        {groups.map((group) => (
          <nav key={group.id} aria-labelledby={group.id}>
            <h2 id={group.id} className="mt-0 mb-2 text-sm leading-5 font-bold tracking-normal">
              {group.title}
            </h2>
            <FooterList links={group.links} />
          </nav>
        ))}
      </div>
    </footer>
  );
}

function FooterList({ links, className }: { links: readonly FooterLink[]; className?: string }) {
  return (
    <ul className={cn('m-0 list-none p-0', className)}>
      {links.map((link) => (
        <li key={link.href}>
          <Link
            href={link.href}
            className="inline-flex min-h-11 items-center text-[15px] text-foreground no-underline hover:underline"
          >
            {link.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
