import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import { IskeletListesi } from '@/components/koro/iskelet';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { EVENTS_PATH } from '../paths';

/**
 * Dizin ve metin sayfalarının ortak parçaları (koro-design S1 `koro-liste-sayfa`, `koro-metin-sayfa`; WEB-112):
 * büyük sıkı başlık, kart ızgarası, boş/hata/yükleniyor hâlleri. Sayfanın tek `h1`'i.
 */
export const listeBaslikSinifi =
  'mt-2 mb-5 text-[32px] leading-[38px] font-bold tracking-[-0.03em] sm:mt-0 sm:text-5xl sm:leading-[52px] sm:tracking-[-0.035em]';

export function ListeBasligi({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <h1 id={id} className={listeBaslikSinifi}>
      {children}
    </h1>
  );
}

/**
 * Kart ızgarası (S1 `koro-sayfa-izgara`): 1 / 640 px'te 2 / 1024 px'te 4 (ya da 3) sütun; 16 px, 640 üstünde 24×20.
 * `sik`: şirket satırları (S1 `koro-sirket-liste`), her yönde 12 px.
 */
export function listeIzgaraSinifi(columns: 3 | 4 = 4, sik = false) {
  return cn(
    'm-0 grid list-none grid-cols-1 p-0 pb-14 sm:grid-cols-2',
    sik ? 'gap-3' : 'gap-4 sm:gap-x-5 sm:gap-y-6',
    columns === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3',
  );
}

/**
 * Boş liste: süzgeç varsa "Bu filtrelere uyan … yok." + "Filtreleri temizle", yoksa "Henüz … yok." + "Etkinlikleri
 * keşfet" (prototip `koro-liste-bos`, `durum=bos`).
 */
export async function ListeBos({
  path,
  filtered,
  empty,
  noResults,
}: {
  path: string;
  filtered: boolean;
  empty: string;
  noResults: string;
}) {
  const t = await getTranslations('public');
  return filtered ? (
    <BosDurum
      kind="no-results"
      title={noResults}
      action={
        <Link href={path} className={buttonVariants({ size: 'sm' })}>
          {t('filters.clear')}
        </Link>
      }
    />
  ) : (
    <BosDurum
      kind="start"
      title={empty}
      action={
        <Link href={EVENTS_PATH} className={buttonVariants({ size: 'sm' })}>
          {t('exploreEvents')}
        </Link>
      }
    />
  );
}

/**
 * Bölüm hatası (S1 `koro-bos--hata`): "Yüklenemedi." + "Tekrar dene". Sunucu bileşeninde: düğme aynı adresi yeniden
 * açan bağlantıdır (JS'siz de çalışır).
 */
export async function ListeHatasi({
  path,
  query,
  title,
}: {
  path: string;
  query?: Record<string, string>;
  /** Varsayılan "Yüklenemedi." */
  title?: string;
}) {
  const t = await getTranslations('errorPages');
  return (
    <BosDurum
      kind="error"
      title={title ?? t('section.title')}
      action={
        <Link href={{ pathname: path, query }} className={buttonVariants({ size: 'sm' })}>
          {t('retry')}
        </Link>
      }
    />
  );
}

/** Yükleniyor (S1 `durum=yukleniyor`): başlık + iskelet kart ızgarası; ilk kart canlı üç sesli. */
export async function ListeYukleniyor({
  title,
  label,
  count = 8,
  columns = 4,
  sik,
}: {
  title: string;
  /** Canlı kartın metni ("Kulüpler yükleniyor…"). */
  label: string;
  count?: number;
  columns?: 3 | 4;
  /** Şirket listesi aralığı (`listeIzgaraSinifi`). */
  sik?: boolean;
}) {
  const t = await getTranslations('errorPages');
  return (
    <main id="main" aria-busy="true">
      <ListeBasligi>{title}</ListeBasligi>
      <IskeletListesi
        count={count}
        label={label}
        liveLabel={t('loading')}
        className={listeIzgaraSinifi(columns, sik)}
      />
    </main>
  );
}
