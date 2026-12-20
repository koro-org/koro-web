'use client';

import { useLocale } from 'next-intl';
import { useEffect, useRef } from 'react';

import { useRouter } from '@/i18n/navigation';
import { localePrefix } from '@/i18n/routing';

/** Arama kutusunda yazılmış ama gönderilmemiş metin; gönderilenle aynıysa `undefined`. */
export function aramaTaslagi(input: HTMLInputElement | null): string | undefined {
  if (!input) return undefined;
  const draft = input.value.trim();
  return draft === input.defaultValue.trim() ? undefined : draft;
}

/**
 * Bağlantının adresindeki arama parametresini taslakla değiştirir (boş taslak parametreyi kaldırır). Dönen yol dil
 * öneksizdir (`useRouter` dili yeniden ekler).
 */
export function taslakliAdres(href: string, name: string, draft: string, locale: string): string {
  const url = new URL(href, window.location.href);
  if (draft) url.searchParams.set(name, draft);
  else url.searchParams.delete(name);
  const prefix = localePrefix(locale);
  const path =
    prefix && (url.pathname === prefix || url.pathname.startsWith(`${prefix}/`))
      ? url.pathname.slice(prefix.length) || '/'
      : url.pathname;
  return `${path}${url.search}${url.hash}`;
}

/**
 * Yazılmış ama gönderilmemiş arama metnini öteki süzgeçlere taşır (WEB-181, R-008 E7). Telefonda "Robotik" yazıp
 * klavyede Ara'ya basmadan tarih ya da tek seçimli çipe dokunan kişi, kutuda gördüğü sözcüğün sonuçlarını alır: süzgeç
 * çubuğundaki ve seçili filtre çiplerindeki bağlantılar (temizleme hariç) taslakla açılır. Satır içi seçiciler ana formu
 * zaten taslakla gönderir; filtre penceresi taslağı `FilterAutoSubmit` (`draft`) ile alır. Taslak yoksa bağlantılar
 * olduğu gibi çalışır; JS'siz bağlantı son gönderilen sorguyu taşır.
 *
 * Görünmez işaretçi: formu `closest('form')` ile, seçili filtre listesini `selected` kimliğiyle bulur.
 */
export function AramaTaslagi({
  name,
  inputId,
  selected,
}: {
  /** Arama parametresi (`ara`). */
  name: string;
  /** Arama girdisinin kimliği. */
  inputId: string;
  /** Formun dışındaki seçili filtre çiplerinin kapsayıcısı. */
  selected?: string;
}) {
  const marker = useRef<HTMLSpanElement>(null);
  const router = useRouter();
  const locale = useLocale();
  useEffect(() => {
    const form = marker.current?.closest('form');
    if (!form) return;
    const roots = [form, selected ? document.getElementById(selected) : null].filter(
      (node): node is HTMLElement => node !== null,
    );
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.('a[href]');
      if (!(link instanceof HTMLAnchorElement) || link.target === '_blank') return;
      const draft = aramaTaslagi(document.getElementById(inputId) as HTMLInputElement | null);
      if (draft === undefined) return;
      // Bağlantının kendi (Next) gezinmesi yerine taslaklı adres: olay yakalama evresinde durdurulur.
      event.preventDefault();
      event.stopPropagation();
      router.push(taslakliAdres(link.href, name, draft, locale));
    };
    for (const root of roots) root.addEventListener('click', onClick, true);
    return () => {
      for (const root of roots) root.removeEventListener('click', onClick, true);
    };
  }, [name, inputId, selected, router, locale]);
  return <span ref={marker} hidden />;
}
