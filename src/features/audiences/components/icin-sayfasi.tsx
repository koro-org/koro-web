import {
  CalendarIcon,
  CalendarPlusIcon,
  GraduationCapIcon,
  InfoIcon,
  type LucideIcon,
  MegaphoneIcon,
  QrCodeIcon,
  ShieldIcon,
  TargetIcon,
  UsersIcon,
} from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { connection } from 'next/server';

import { KirpmaKapak, type KirpmaKadraji } from '@/components/koro/kirpma-kapak';
import { buttonVariants } from '@/components/ui/button';
import { CLUBS_PATH, COMPANIES_PATH, UNIVERSITIES_PATH } from '@/features/public/paths';
import { publicPageMetadata } from '@/features/public/seo';
import { CLAIM_ANCHOR, SOURCES_PATH } from '@/features/sources/view';
import { Link } from '@/i18n/navigation';
import { initLocale, type LocaleParams } from '@/i18n/server';
import { COMPANY_CREATE_PATH } from '@/lib/routes';

import { type Audience, AUDIENCE_PATHS } from '../paths';

const ITEM_KEYS = ['item1', 'item2', 'item3'] as const;
// Geçici test adresi. Üniversite iletişim adresi belirlenince buradan değiştirilecek.
const UNIVERSITY_CONTACT = 'mailto:universiteler@example.com';

type Eylem = { href: string; key: 'primary' | 'secondary' };

/**
 * Kitle başına içerik (prototip `icin.html`): üç madde (simge + cümle), birincil düğme, metin bağlantısı, kırpma
 * kadrajı.
 */
const AUDIENCES: Record<
  Audience,
  { items: readonly LucideIcon[]; primary: Eylem; secondary: Eylem; kadraj: KirpmaKadraji }
> = {
  club: {
    items: [CalendarPlusIcon, QrCodeIcon, UsersIcon],
    primary: { href: CLUBS_PATH, key: 'primary' },
    secondary: { href: `${SOURCES_PATH}#${CLAIM_ANCHOR}`, key: 'secondary' },
    kadraj: 'sag-ses',
  },
  company: {
    items: [MegaphoneIcon, TargetIcon, ShieldIcon],
    primary: { href: COMPANY_CREATE_PATH, key: 'primary' },
    secondary: { href: COMPANIES_PATH, key: 'secondary' },
    kadraj: 'genis',
  },
  university: {
    items: [GraduationCapIcon, CalendarIcon, InfoIcon],
    primary: { href: UNIVERSITY_CONTACT, key: 'primary' },
    secondary: { href: UNIVERSITIES_PATH, key: 'secondary' },
    kadraj: 'oluk',
  },
};

export async function audienceMetadata(
  { params }: LocaleParams,
  audience: Audience,
): Promise<Metadata> {
  const locale = await initLocale(params);
  await connection(); // site adresi (kanonik) istek anında; build'de çalışma zamanı env'i yok
  const t = await getTranslations({ locale });
  return publicPageMetadata({
    path: AUDIENCE_PATHS[audience],
    locale,
    title: t(`audiences.${audience}.title`),
    description: t(`audiences.${audience}.heading`),
    siteName: t('common.appName'),
  });
}

/**
 * "… için" sayfası (koro-design S1 B34, `--oneri`; WEB-112): tek açık mavi pano, büyük başlık (sayfanın `h1`'i), üç
 * madde, eylemler; geniş ekranda sağ altta süs kırpma. Kişisel veri ve veri okuması yok.
 */
export async function IcinSayfasi({ params, audience }: LocaleParams & { audience: Audience }) {
  await initLocale(params);
  const t = await getTranslations('audiences');
  const { items, primary, secondary, kadraj } = AUDIENCES[audience];
  return (
    <main id="main">
      <section
        aria-labelledby="icin-baslik"
        className="relative mt-0 mb-0 grid gap-8 overflow-hidden rounded-koro-kart bg-muted px-6 py-8 sm:-mt-2 lg:px-14 lg:py-16"
      >
        <div className="relative z-10 flex max-w-160 flex-col gap-6">
          <h1
            id="icin-baslik"
            className="m-0 text-[32px] leading-[38px] font-bold tracking-[-0.03em] lg:text-5xl lg:leading-[52px]"
          >
            {t(`${audience}.heading`)}
          </h1>
          <ul className="m-0 flex list-none flex-col gap-3 p-0 text-[17px] leading-[26px]">
            {items.map((Icon, index) => (
              <li key={ITEM_KEYS[index]} className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-card text-primary"
                >
                  <Icon className="size-6" />
                </span>
                <span className="pt-2.5">{t(`${audience}.${ITEM_KEYS[index]!}`)}</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            {primary.href.startsWith('mailto:') ? (
              <a href={primary.href} className={buttonVariants()}>
                {t(`${audience}.${primary.key}`)}
              </a>
            ) : (
              <Link href={primary.href} className={buttonVariants()}>
                {t(`${audience}.${primary.key}`)}
              </Link>
            )}
            <Link
              href={secondary.href}
              className="-ml-2 inline-flex min-h-11 items-center rounded-full px-2 text-[15px] font-semibold text-foreground underline underline-offset-3 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {t(`${audience}.${secondary.key}`)}
            </Link>
          </div>
        </div>
        <KirpmaKapak
          kadraj={kadraj}
          ratio="dikey"
          decorative
          className="pointer-events-none absolute -right-10 -bottom-10 hidden w-55 rounded-koro-kart opacity-90 md:block"
        />
      </section>
    </main>
  );
}
