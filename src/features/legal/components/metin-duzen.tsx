import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import { IskeletKart } from '@/components/koro/iskelet';
import { buttonVariants } from '@/components/ui/button';
import { DISCLOSURE_PATH } from '@/features/disclosure/view';
import { PRODUCTS_PATH } from '@/features/products/view';
import { ListeBasligi } from '@/features/public/components/liste-sayfasi';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { LEGAL_PATHS } from '../paths';

/**
 * Metin sayfaları (koro-design S1 `koro-metin-sayfa`, B28 Kaynaklar ve B29 Hukuki metinler; WEB-112): içindekiler
 * solda (≥ 1024 px yapışkan, 220 px; klavye sırası görsel sırayla aynı, NOTLAR §6.5), metin sütunu en çok 72 karakter,
 * 17/26 px; bölüm başlığı 24 px, çapaya kaydırmada üst çubuk payı.
 */
export const metinSinifi = cn(
  'max-w-[72ch] text-[17px] leading-[26px]',
  '[&_h2]:my-0 [&_h2]:scroll-mt-[max(5.5rem,var(--ust-cubuk-yukseklik))] [&_h2]:pt-4 [&_h2]:pb-3 [&_h2]:text-2xl [&_h2]:leading-[30px] [&_h2]:font-bold [&_h2]:tracking-[-0.02em]',
  '[&_h3]:mt-5 [&_h3]:mb-2 [&_h3]:text-lg [&_h3]:leading-6 [&_h3]:font-bold',
  '[&_h2:not(:first-child)]:mt-6 [&_section+section]:mt-6 [&_p]:mb-0 [&_p+p]:mt-3 [&>p+div]:mt-3 [&_ul]:mt-3 [&_ol]:mt-3',
  '[&_code]:rounded-md [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-px [&_code]:text-[15px]',
);

export type IcindekilerOgesi = { id: string; label: string };

export async function MetinDuzen({
  toc,
  children,
}: {
  /** İçindekiler; boşsa sütun yok, metin tek başına. */
  toc: readonly IcindekilerOgesi[];
  children: ReactNode;
}) {
  if (toc.length === 0) return <div className={metinSinifi}>{children}</div>;
  const t = await getTranslations('legal');
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[220px_minmax(0,72ch)] lg:gap-10">
      <nav aria-label={t('toc')} className="lg:sticky lg:top-22">
        <ul className="m-0 list-none p-0">
          {toc.map((item) => (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                className="flex min-h-11 items-center rounded-full font-semibold text-foreground no-underline hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className={metinSinifi}>{children}</div>
    </div>
  );
}

/** Metin bölümü (S1 `koro-metin__bolum`): çapa hedefi `section` (`id`), başlığıyla adlanır (`<id>-b`). */
export function MetinBolumu({
  id,
  title,
  children,
}: {
  id: string;
  title: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-b`}
      className="mb-0 scroll-mt-[max(5.5rem,var(--ust-cubuk-yukseklik))]"
    >
      <h2 id={`${id}-b`}>{title}</h2>
      {children}
    </section>
  );
}

export type HukukiSayfa = 'privacy_notice' | 'terms_of_use' | 'security' | 'products';

const HUKUKI_SAYFALAR: readonly { key: HukukiSayfa; href: string }[] = [
  { key: 'privacy_notice', href: LEGAL_PATHS.privacy_notice },
  { key: 'terms_of_use', href: LEGAL_PATHS.terms_of_use },
  { key: 'security', href: DISCLOSURE_PATH },
  { key: 'products', href: PRODUCTS_PATH },
];

/**
 * Hukuki metinler ve bilgi sayfalarının ortak başı (S1 B29): sayfa başlığı (tek `h1`) ve dört sayfayı bağlayan yatay
 * menü (`koro-ayar-menu--yatay`: hap bağlantılar, geçerli olan `aria-current="page"` + limon nokta; dar ekranda yatay
 * kayar). Her sayfa ayrı rota.
 */
export async function HukukiBasi({ current }: { current: HukukiSayfa }) {
  const t = await getTranslations('legal.nav');
  return (
    <>
      <ListeBasligi>{t(current)}</ListeBasligi>
      <nav aria-label={t('label')} className="mb-6">
        <ul className="-mx-(--kenar) m-0 flex list-none gap-2 overflow-x-auto px-(--kenar) py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {HUKUKI_SAYFALAR.map(({ key, href }) => (
            <li key={key} className="shrink-0">
              <Link
                href={href}
                aria-current={key === current ? 'page' : undefined}
                className="relative inline-flex min-h-11 items-center rounded-full px-4 text-base font-semibold whitespace-nowrap text-foreground no-underline hover:bg-muted focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring aria-[current=page]:bg-muted aria-[current=page]:font-bold aria-[current=page]:text-primary aria-[current=page]:after:ml-2 aria-[current=page]:after:size-2 aria-[current=page]:after:rounded-full aria-[current=page]:after:bg-koro-limon aria-[current=page]:after:content-['']"
              >
                {t(key)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}

/** "Bu metin henüz yayımlanmadı." (S1 `durum=bos`; görsel yok). */
export async function MetinYayimlanmadi() {
  const t = await getTranslations('legal');
  return (
    <div className="flex flex-col items-center rounded-koro-kart bg-muted px-7.5 py-8.5 text-center">
      <p className="m-0 text-xl font-bold tracking-[-0.015em]">{t('notPublished')}</p>
    </div>
  );
}

/** "Metin yüklenemedi." + Tekrar dene (S1 `durum=hata`): aynı adresi yeniden açan bağlantı. */
export async function MetinHatasi({ path }: { path: string }) {
  const [t, tErrors] = await Promise.all([getTranslations('legal'), getTranslations('errorPages')]);
  return (
    <BosDurum
      kind="error"
      title={t('unavailable')}
      action={
        <Link href={path} className={buttonVariants({ size: 'sm' })}>
          {tErrors('retry')}
        </Link>
      }
    />
  );
}

/** "Metin yükleniyor…" (S1 `durum=yukleniyor`): tek canlı iskelet kart. */
export async function MetinYukleniyor({ label }: { label: string }) {
  const t = await getTranslations('errorPages');
  return <IskeletKart live label={label} liveLabel={t('loading')} className="max-w-[72ch]" />;
}
