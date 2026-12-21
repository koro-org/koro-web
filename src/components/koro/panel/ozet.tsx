import { ChevronRightIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import type { Sayi } from '@/components/koro/grafik/sayi';
import { SayiMetni } from '@/components/koro/grafik/sayi-metni';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { YalinKart } from './panel-p2';

/**
 * Panel ana sayfasının özet parçaları (koro-design v1.2 `panel.css` `s1-*`, `s2-*`; WEB-168, WEB-197): bölüm üstü,
 * yan yana sayılar, grafik kartı. Şirket ve kulüp ana sayfası aynı parçaları kullanır; metin ve sayı çağırandan.
 */

const bagSinifi =
  'inline-flex min-h-11 items-center gap-1 rounded-sm text-[13px] leading-[18px] font-medium whitespace-nowrap text-muted-foreground no-underline hover:text-foreground hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring lg:min-h-8';

export type BolumUstProps = {
  id: string;
  baslik: string;
  href?: string;
  bag?: string;
};

/** Bölüm üstü (`s1-bolum__ust`): küçük başlık solda, ikincil bağlantı sağda. */
export function BolumUst({ id, baslik, href, bag }: BolumUstProps) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
      <h2
        id={id}
        className="m-0 text-[13px] leading-[18px] font-semibold tracking-[0.01em] text-muted-foreground"
      >
        {baslik}
      </h2>
      {href && bag ? (
        <Link href={href} className={bagSinifi}>
          {bag}
          <ChevronRightIcon aria-hidden="true" className="size-3.5" />
        </Link>
      ) : null}
    </div>
  );
}

export type OzetSayisi = {
  anahtar: string;
  ad: string;
  sayi: Sayi;
  /** Sayının altındaki tek cümle. */
  baglam?: string | null;
  /** Sayının listesi: bütün kutu tıklanır, bağlantının adı sayının adıdır. */
  href?: string;
};

/** Yan yana sayılar (prototip `dortSayi`): dört ya da üç sayı; dar ekranda ikişerli. Sayı yoksa bölüm yok. */
export function SayiSeridi({
  sayilar,
  ...ust
}: BolumUstProps & { sayilar: readonly OzetSayisi[] }) {
  if (sayilar.length === 0) return null;
  return (
    <section aria-labelledby={ust.id} className="m-0 flex flex-col gap-3">
      <BolumUst {...ust} />
      <dl
        className={cn(
          'm-0 grid grid-cols-2 border-y',
          sayilar.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4',
        )}
      >
        {sayilar.map(({ anahtar, ad, sayi, baglam, href }) => (
          <div
            key={anahtar}
            className={cn(
              'flex min-w-0 flex-col gap-1 py-4 pr-4 even:border-l even:pl-4 even:pr-0 [&:nth-child(n+3)]:border-t lg:px-6 lg:py-5 lg:first:pl-0 lg:even:pr-6 lg:[&:nth-child(n+2)]:border-l lg:[&:nth-child(n+3)]:border-t-0',
              // Üç sayıda sonuncu dar ekranda satırı doldurur, çizgi yarım kalmaz.
              sayilar.length === 3 && 'max-lg:last:col-span-2',
              href && 'relative',
            )}
          >
            <dt className="text-[13px] leading-[18px] font-medium text-muted-foreground">
              {href ? (
                <Link
                  href={href}
                  className="text-inherit no-underline after:absolute after:inset-0 after:rounded-md hover:underline focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:-outline-offset-3 focus-visible:after:outline-ring"
                >
                  {ad}
                </Link>
              ) : (
                ad
              )}
            </dt>
            <dd
              className={cn(
                'm-0',
                sayi.tur === 'veriYok' || sayi.tur === 'gosterilmiyor'
                  ? 'text-lg leading-[34px] font-medium text-muted-foreground'
                  : 'panel-sayi',
              )}
            >
              <SayiMetni sayi={sayi} />
            </dd>
            {baglam ? (
              <dd className="m-0 text-[13px] leading-[18px] text-muted-foreground tabular-nums">
                {baglam}
              </dd>
            ) : null}
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Grafik kartı (prototip `s2-*`): bölüm üstü + içgörü cümlesi (`KartCumlesi`) + grafik. */
export function GrafikKarti({ children, ...ust }: BolumUstProps & { children: ReactNode }) {
  return (
    <YalinKart aria-labelledby={ust.id} className="gap-4 lg:px-6 lg:py-5">
      <BolumUst {...ust} />
      {children}
    </YalinKart>
  );
}

/** Kartın içgörü cümlesi: 18/26. */
export function KartCumlesi({ children }: { children: ReactNode }) {
  return <p className="m-0 text-lg leading-[26px] font-medium tracking-[-0.01em]">{children}</p>;
}

/** Cümle içindeki sayı (`t.rich` `n` etiketi). */
export const cumleSayisi = (chunks: ReactNode) => (
  <strong className="font-bold tabular-nums">{chunks}</strong>
);
