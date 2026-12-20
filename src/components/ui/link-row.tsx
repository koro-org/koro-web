import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/**
 * Tek başına duran bağlantı (WEB-142): "Listeye dön", "Herkese açık sayfa", ilgili sayfalar listesi. Panel gövdesi
 * 14/20 olduğundan çıplak `<p><Link>` 20 px yüksek kalıyor ve WCAG 2.5.8'in 24 px'lik hedefini tutmuyordu. Panelde
 * hedef 32 px (koro-design `p4-geri`, `koro-kutu__baglanti`), 1024 px altında 44; sitede görünüm değişmez.
 * `inline-block` + dolgu: uzun ad sarar, içteki `<code>` ve boşluklar bozulmaz.
 *
 * Cümle içindeki bağlantı bunu kullanmaz (satır aralığı açılır). CSS metin düğümünü göremediği için ayrımı bileşen
 * yapar; panelde çıplak kullanım `architecture.test.ts`'te kırılır.
 */
const TARGET = 'panel:[&_a]:inline-block panel:[&_a]:py-3 lg:panel:[&_a]:py-1.5';

/** Tek bağlantılı satır (`<p>`). */
export function LinkRow({ className, ...props }: ComponentProps<'p'>) {
  return <p data-slot="link-row" className={cn(TARGET, className)} {...props} />;
}

/** Panelde girintisiz bağlantı satırları. Liste anlamı imleri gizleyen tarayıcılarda da korunur. */
export function LinkList({ className, ...props }: ComponentProps<'ul'>) {
  return (
    <ul
      data-slot="link-list"
      role="list"
      className={cn('list-disc panel:list-none panel:ps-0', TARGET, className)}
      {...props}
    />
  );
}
