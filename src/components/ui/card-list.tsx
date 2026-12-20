import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

import { cardClassName } from './card';

/**
 * Kart listesi (WEB-048b): kulüp/şirket/etkinlik/gönderi listeleri, panel satırları. Dar ekranda tek sütun, geniş
 * ekranda `columns` kadar sütun; liste imi yok (`<ul>` anlamı korunur). Satır içindeki eylemler kartın altında sarar.
 * Kart içi `h2`/`h3`/`p`/`dl` boşlukları sıkıdır (`CardListItem`); öğeler `gap` ile ayrılır. Sınıfsız `h2`/`h3` kart
 * başlığı ölçüsündedir (18 px); sınıf taşıyan başlık kendi ölçüsünü ve boşluğunu korur (WEB-124: kart başlığının
 * altındaki bölüm başlığı `cardSubheadingClassName`). Tek satırlık özet (ad · durum · bağlantı) tek `<p>` içinde yazılır:
 * kart `flex-col` olduğundan düz metin, bağlantı ve rozet ayrı ayrı satıra düşer (WEB-142).
 */
const COLUMNS = {
  1: '',
  2: 'sm:grid-cols-2',
  3: 'sm:grid-cols-2 lg:grid-cols-3',
} as const;

export function CardList({
  className,
  columns = 1,
  ...props
}: ComponentProps<'ul'> & { columns?: keyof typeof COLUMNS }) {
  return (
    <ul
      data-slot="card-list"
      data-columns={columns}
      className={cn('mb-6 grid list-none gap-3 p-0', COLUMNS[columns], className)}
      {...props}
    />
  );
}

export function CardListItem({ className, ...props }: ComponentProps<'li'>) {
  return (
    <li
      data-slot="card-list-item"
      className={cn(
        cardClassName,
        // Kart içi başlık ve paragraflar sıkı: sayfa ölçeğindeki boşluklar kartta küçülür.
        'flex min-w-0 flex-col gap-2 panel:[&>button]:self-start panel:[&>article>button]:self-start panel:[&>article>*:last-child]:mb-0 [&_:is(h2,h3):not([class])]:my-0 [&_:is(h2,h3):not([class])]:text-lg [&_dl]:mb-0 panel:[&_dl+p]:mt-2 [&_p]:mb-0 [&>article]:flex [&>article]:flex-col [&>article]:gap-1.5',
        className,
      )}
      {...props}
    />
  );
}

/**
 * Panel kartında kart başlığının altındaki bölüm başlığı (WEB-124; `panel-baslik-3`, 15/22 600): kart başlığından (18)
 * küçük, ayırmak için üstte boşluk. Kartın ilk öğesiyse `cardClassName` üst boşluğu sıfırlar.
 */
export const cardSubheadingClassName = 'mt-4 mb-2 panel-baslik-3';

/**
 * Etiket listesi (beceriler, diller, kulüpler gibi kısa öğeler): yan yana, sarar; her öğe yuvarlak etiket. Uzun içerik
 * (deneyim, kayıt) için `CardList`.
 */
export function ChipList({ className, ...props }: ComponentProps<'ul'>) {
  return <ul className={cn('mb-4 flex list-none flex-wrap gap-2 p-0', className)} {...props} />;
}

export function ChipListItem({ className, ...props }: ComponentProps<'li'>) {
  return (
    <li
      className={cn(
        'max-w-full rounded-full bg-secondary px-3 py-1 text-sm text-secondary-foreground',
        className,
      )}
      {...props}
    />
  );
}
