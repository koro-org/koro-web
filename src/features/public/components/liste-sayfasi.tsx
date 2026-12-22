import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import { IskeletListesi } from '@/components/koro/iskelet';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { EVENTS_PATH } from '../paths';
import { ListeFiltresiIskeleti } from './liste-filtresi';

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

/**
 * Liste başına iskelet: süzgecin düzeni, ızgara ve kartın gerçek yüksekliği (tek satırlık ad ve alt satırla ölçüldü:
 * `ClubListCard` 178, `CompanyRow` 108, `UniversiteKarti` 156 px).
 */
const ISKELETLER = {
  kulup: {
    duzen: 'satir',
    columns: 4,
    sik: false,
    kart: { kapaksiz: true, className: 'h-[178px]' },
  },
  sirket: { duzen: 'cip', columns: 3, sik: true, kart: { kapaksiz: true, className: 'h-27' } },
  universite: {
    duzen: 'satir',
    columns: 3,
    sik: false,
    kart: { kapaksiz: true, className: 'h-39' },
  },
} as const;

/**
 * Yükleniyor (S1 `durum=yukleniyor`): başlık, süzgecin yeri, iskelet kart ızgarası; ilk kart canlı üç sesli. Gerçek
 * sayfayla aynı yerleri kaplar (WEB-211). Sonucun kaç kart olduğu burada bilinmez, altlık bu yüzden içerikle birlikte
 * görünür (`globals.css`).
 */
export async function ListeYukleniyor({
  title,
  label,
  liste,
  count = 8,
}: {
  title: string;
  /** Canlı kartın metni ("Kulüpler yükleniyor…"). */
  label: string;
  liste: keyof typeof ISKELETLER;
  count?: number;
}) {
  const t = await getTranslations('errorPages');
  const { duzen, columns, sik, kart } = ISKELETLER[liste];
  return (
    <main id="main" aria-busy="true">
      <ListeBasligi>{title}</ListeBasligi>
      <ListeFiltresiIskeleti duzen={duzen} />
      <IskeletListesi
        count={count}
        label={label}
        liveLabel={t('loading')}
        kart={kart}
        className={listeIzgaraSinifi(columns, sik)}
      />
    </main>
  );
}
