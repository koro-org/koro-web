'use client';

import { Children, isValidElement, type ReactNode, Suspense, use } from 'react';

const LAZY = Symbol.for('react.lazy');

/**
 * Akarken içeriği **tek parça** getirir (WEB-220); belgede öğe açmaz. Yalnız sunucudaki HTML çizimini etkiler:
 * tarayıcıda çocuklarını olduğu gibi döndürür.
 *
 * Sunucu bileşenlerinin çıktısı satır satır gelir (büyük ağaç 3200 bayttan sonra yeni satıra bölünür, async bileşen
 * kendi satırıdır). `loading.tsx`/`<Suspense>` yedeği tarayıcıya gittikten sonra çizilen içerikte gelmemiş satırın
 * yerine yer tutucu yazılır, satır belgenin sonuna gizli eklenir ve yerine betik taşır: JavaScript'siz okurda bağlantı
 * ve tablo satırları kaybolur. Burada bütün satırlar beklenir, içerik bir kerede çizilir. JavaScript'li okur beklemez:
 * React yedeği zaten ancak son parça gelince içerikle değiştirir.
 *
 * İçteki `<Suspense>`'in içeriği beklenmez (yedeği beklenir): o bölüm bilerek sonra gelir. Kullanım: yedeğin yerine
 * geçen içeriğin **en dışında** (`<main>`'in de dışında); panel sayfalarında `guardPage` ve `wholePage` koyar.
 *
 * React'in bunun için ayarı yok (`progressiveChunkSize` yalnız biten sınırı böler, Next de açmaz). Gelmemiş satırı
 * `Children` bekletir (belgeli davranış: tembel öğeyi çözer, hazır değilse askıya alır); iç bilgi yalnız tembel öğenin
 * `$$typeof` imidir. İm değişirse sayfa eskisi gibi parça parça gelir, bozulmaz; `e2e/no-script.spec.ts` kırılır.
 */
export function ArriveWhole({ children }: { children: ReactNode }) {
  if (typeof window === 'undefined') {
    // Gelen satır yeni satırlar içerebilir: hepsi gelene dek sürer.
    for (let rows = pendingRows(children); rows.length > 0; rows = pendingRows(children)) {
      use(Promise.allSettled(rows));
    }
  }
  return children;
}

/** Ağaçta (öznitelikler dahil) henüz gelmemiş satırlar. Hatalı satır beklenmez: hata çizilirken yerinde fırlar. */
export function pendingRows(root: unknown): PromiseLike<unknown>[] {
  const pending: PromiseLike<unknown>[] = [];
  const seen = new WeakSet<object>();
  const visit = (value: unknown): void => {
    if (typeof value !== 'object' || value === null || seen.has(value)) return;
    seen.add(value);
    if (Array.isArray(value)) value.forEach(visit);
    else if ('$$typeof' in value && value.$$typeof === LAZY) {
      try {
        Children.forEach(value as unknown as ReactNode, visit);
      } catch (thrown) {
        if (isPromiseLike(thrown)) pending.push(thrown);
      }
    } else if (isValidElement<Record<string, unknown>>(value)) {
      if (value.type === Suspense) visit(value.props.fallback);
      else {
        visit(value.type);
        Object.values(value.props).forEach(visit);
      }
    } else if (Object.getPrototypeOf(value) === Object.prototype)
      Object.values(value).forEach(visit);
  };
  visit(root);
  return pending;
}

const isPromiseLike = (value: unknown): value is PromiseLike<unknown> =>
  typeof value === 'object' &&
  value !== null &&
  'then' in value &&
  typeof value.then === 'function';
