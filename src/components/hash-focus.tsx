'use client';

import { useEffect } from 'react';

/**
 * Adresin çapası bu kimliklerden biriyse sayfa çizilince o bölüme kaydırır ve başlığına odaklanır (WEB-178, UX
 * `ogrenci-sirket-erisimleri`). Gerekçe: segmentin `loading.tsx`'i önce çizildiğinde Next'in çapa kaydırması hedefi
 * bulamaz ve sayfa tepede açılır; telefonda "Şirket erişimleri" 1.300 px aşağıda kalıyordu. Kaydırma bölümün
 * (`<section>`, `scroll-mt-*` payı orada) başına; başlık odak alabilsin diye `tabindex="-1"`. Çapa başka bir şeyse ya
 * da öğe yoksa hiçbir şey yapmaz.
 */
export function HashFocus({ ids }: { ids: readonly string[] }) {
  const key = ids.join(' ');
  useEffect(() => {
    let id: string;
    try {
      id = decodeURIComponent(window.location.hash.slice(1));
    } catch {
      return;
    }
    if (!id || !key.split(' ').includes(id)) return;
    const target = document.getElementById(id);
    if (!target) return;
    (target.closest('section') ?? target).scrollIntoView?.({ block: 'start' });
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  }, [key]);
  return null;
}
