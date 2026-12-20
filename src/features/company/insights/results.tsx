import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { oranSinifi } from '@/components/koro/grafik/oran';
import { ulasilanKitle } from '@/components/koro/grafik/sayi';
import { SayiMetni } from '@/components/koro/grafik/sayi-metni';
import { Link } from '@/i18n/navigation';
import type { CompanyStats } from '@/lib/api/generated/model';
import { cn } from '@/lib/utils';

/**
 * Şirket paneli Sonuçlar'ın sade blokları (WEB-169; koro-design v1.2 `sonuclar.mjs`, S1 "az kart, çok tipografi"):
 * küçük etiket başlıklı bölüm (`s1-bolum`), Duyuru etkisi (tek satırda üç sayı) ve Kalan haklar (dört satır, ince
 * çubuk). Ana sayfadaki dört sayı (yayımlanan duyuru, gönderilen iletişim talebi, kabul oranı, verilen sipariş) burada
 * tekrar etmez. Sayılar Go'nun `getCompanyStats`'ından; istemci hesaplamaz (kalan hak da Go'nun).
 */

/** Bölüm (`s1-bolum`): 13/18 ikincil etiket başlık (`h2`), sağda isteğe bağlı ikincil bağlantı. */
export function SonucBolumu({
  id,
  baslik,
  bag,
  children,
}: {
  id: string;
  baslik: string;
  bag?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <h2
          id={id}
          className="m-0 text-[13px] leading-[18px] font-semibold tracking-[0.01em] text-muted-foreground"
        >
          {baslik}
        </h2>
        {bag}
      </div>
      {children}
    </section>
  );
}

/** Ölçü (`s1-olcu`): ad + 28/34 sayı; şeritte ince ayraçlarla. */
function Olcu({ ad, children }: { ad: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 py-4 pr-5 not-first:border-t sm:px-6 sm:not-first:border-t-0 sm:not-first:border-l sm:first:pl-0">
      <dt className="text-[13px] leading-[18px] font-medium text-muted-foreground">{ad}</dt>
      <dd className="m-0 text-[28px] leading-[34px] font-semibold tracking-[-0.025em] tabular-nums">
        {children}
      </dd>
    </div>
  );
}

/** Duyuru etkisi: beğeni ve kaydetme (kesin), bildirimin ulaştığı öğrenci ("en az N", eşik altı "10’dan az"). */
export function DuyuruEtkisi({ stats }: { stats: CompanyStats }) {
  const t = useTranslations('company.insights');
  const format = useFormatter();
  return (
    <SonucBolumu id="sonuclar-duyuru-etkisi" baslik={t('sonuclar.duyuruEtkisi')}>
      <dl className="m-0 grid grid-cols-1 border-y sm:grid-cols-3">
        <Olcu ad={t('duyuru.begeni')}>{format.number(stats.posts.likes)}</Olcu>
        <Olcu ad={t('duyuru.kaydetme')}>{format.number(stats.posts.saves)}</Olcu>
        <Olcu ad={t('sonuclar.ulasan')}>
          <SayiMetni
            sayi={ulasilanKitle(stats.dispatches.sent)}
            birim="ogrenci"
            niteleyiciClassName="text-base font-medium text-muted-foreground"
          />
        </Olcu>
      </dl>
    </SonucBolumu>
  );
}

/**
 * Kalan haklar (`s1-haklar`): her hak bir satır: ad (+ süreli hakta bitiş), kullanılanı gösteren ince çubuk,
 * "x / y, kalan n". "Hakları gör" yalnız yönetici ipucunda (`haklar`: Sponsorluk › Haklar). Hak yoksa bölüm yok.
 */
export function KalanHaklar({ stats, haklar }: { stats: CompanyStats; haklar?: string }) {
  const t = useTranslations('company.insights');
  const format = useFormatter();
  if (stats.package.length === 0) return null;
  return (
    <SonucBolumu
      id="sonuclar-kalan-haklar"
      baslik={t('sonuclar.kalanHaklar')}
      bag={
        haklar ? (
          <Link
            href={haklar}
            className="inline-flex min-h-11 items-center text-[13px] leading-[18px] font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline lg:min-h-8"
          >
            {t('sonuclar.haklariGor')}
          </Link>
        ) : undefined
      }
    >
      <ul className="m-0 list-none border-t p-0">
        {stats.package.map((hak) => (
          <li
            key={hak.feature}
            className="grid min-h-12 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-b py-3 sm:grid-cols-[minmax(0,220px)_minmax(0,1fr)_auto] sm:gap-4 sm:py-2"
          >
            <span className="flex flex-col text-sm leading-5 font-medium">
              {t(`ozellik.${hak.feature}`)}
              {hak.access_until ? (
                <time
                  dateTime={hak.access_until}
                  className="text-xs leading-4 font-normal text-muted-foreground"
                >
                  {t('sonuclar.hakBitis', {
                    date: format.dateTime(new Date(hak.access_until), {
                      dateStyle: 'long',
                      timeZone: 'Europe/Istanbul',
                    }),
                  })}
                </time>
              ) : null}
            </span>
            <span
              aria-hidden="true"
              className="order-3 col-span-full block h-1 overflow-hidden rounded-xs bg-(--veri-iz) sm:order-none sm:col-span-1"
            >
              <span
                className={cn(
                  'block h-full w-(--oran) rounded-[inherit] bg-(--veri-tek)',
                  oranSinifi(hak.used, hak.total),
                )}
              />
            </span>
            <span className="text-[13px] leading-[18px] whitespace-nowrap text-muted-foreground tabular-nums">
              {t('sonuclar.hakDegeri', {
                used: hak.used,
                total: hak.total,
                remaining: hak.remaining,
              })}
            </span>
          </li>
        ))}
      </ul>
    </SonucBolumu>
  );
}
