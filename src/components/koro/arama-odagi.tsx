'use client';

import type { ComponentProps, MouseEvent } from 'react';
import { useEffect, useRef } from 'react';

import { useHydrated } from '@/components/forms/client-form';
import { Link } from '@/i18n/navigation';

import { ARAMA_HASH, ARAMA_HEDEFI_ATTR } from './arama-alani';

/** Sayfadaki ilk görünür birincil arama girdisi (gizli üst çubuk kutusu, kapalı bölme sayılmaz). */
export function aramaHedefi(root: ParentNode = document): HTMLInputElement | null {
  for (const node of root.querySelectorAll<HTMLInputElement>(`input[${ARAMA_HEDEFI_ATTR}]`)) {
    if (node.getClientRects().length > 0 || node.offsetParent !== null) return node;
  }
  return null;
}

/** Girdiyi odaklar, yazılmış metni seçer (yeniden yazmak için tek dokunuş). */
function odakla(input: HTMLInputElement) {
  input.focus();
  input.select();
}

/**
 * Üst çubuğun büyüteci (WEB-181, `mobil-ara`): sayfada birincil arama alanı varsa oraya gitmez, alanı odaklar
 * (filtreler adreste kalır); yoksa hedef sayfayı `#ara` ile açar, orada `AramaHedefi` alanı odaklar. JS'siz düz
 * bağlantıdır (hedef sayfa açılır); hidrasyondan önceki dokunuş da öyle davranır. `data-arama-hazir` tıklama
 * dinleyicisinin bağlandığını gösterir (uçtan uca testler bunu bekler, `components.spec` `data-shortcut-ready` gibi).
 */
export function AramaBaglantisi({ onClick, ...props }: ComponentProps<typeof Link>) {
  const hazir = useHydrated();
  return (
    <Link
      {...props}
      data-arama-hazir={hazir ? '' : undefined}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(event);
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey) return;
        if (event.shiftKey || event.altKey) return;
        const input = aramaHedefi();
        if (!input) return;
        event.preventDefault();
        odakla(input);
      }}
    />
  );
}

/**
 * Arama alanının yanına konan görünmez işaretçi: adres `#ara` ile açıldıysa (büyüteçten gelindi) kardeş girdiyi
 * odaklar. İlk çizimde ve aynı sayfada adres parçası değişince çalışır.
 */
export function AramaHedefi() {
  const marker = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const input = marker.current?.parentElement?.querySelector<HTMLInputElement>(
      `input[${ARAMA_HEDEFI_ATTR}]`,
    );
    if (!input) return;
    const focusFromHash = () => {
      if (window.location.hash === `#${ARAMA_HASH}`) odakla(input);
    };
    focusFromHash();
    window.addEventListener('hashchange', focusFromHash);
    return () => window.removeEventListener('hashchange', focusFromHash);
  }, []);
  return <span ref={marker} hidden />;
}
