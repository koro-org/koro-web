'use client';

import { type ComponentProps, useState } from 'react';

/** Hesaplanmış uzunluklar piksel cinsindedir. `auto` gibi anahtar sözcükler pay eklemez. */
function cssPixels(value: string): number {
  if (!value.endsWith('px')) return 0;
  const pixels = Number(value.slice(0, -2));
  return Number.isFinite(pixels) ? pixels : 0;
}

/**
 * Tarayıcı odaklanan başlığı kaydırır ama halka kartın çevresindedir. Gün yaprağının yapışacağı
 * yer üst çubuk ve varsa filtreyi zaten hesaba katar. Geniş ekranda yaprak kartların solundadır.
 */
function revealCard(target: Element): boolean {
  if (!target.matches('[data-card-link]:focus-visible')) return false;
  const card = target.closest('[data-slot="etkinlik-karti"]');
  const day = card?.closest('[data-gun]')?.querySelector('[data-slot="agenda-day"]');
  if (!card || !day) return false;

  const box = card.getBoundingClientRect();
  const heading = day.getBoundingClientRect();
  const style = getComputedStyle(day);
  const overCards = style.position === 'sticky' && heading.right > box.left;
  const bottomBar = document.querySelector('[data-site-bottom-bar]');
  const ring = getComputedStyle(card);
  const gap = Math.ceil(cssPixels(ring.outlineOffset) + cssPixels(ring.outlineWidth)) + 1;
  const top = cssPixels(style.top) + (overCards ? heading.height : 0) + gap;
  const bottom = window.innerHeight - (bottomBar?.getBoundingClientRect().height ?? 0) - gap;

  // Örneğin yatay telefonda kapak ve metin birlikte sığmıyorsa başlık görünür kalsın.
  const titleOnly = box.height > bottom - top;
  const area = titleOnly ? (target.parentElement ?? target).getBoundingClientRect() : box;
  if (area.top < top) window.scrollBy({ top: Math.floor(area.top - top), behavior: 'instant' });
  else if (area.bottom > bottom)
    window.scrollBy({ top: Math.ceil(area.bottom - bottom), behavior: 'instant' });
  return titleOnly;
}

export function AgendaList(props: ComponentProps<'ol'>) {
  const [titleOnly, setTitleOnly] = useState(false);
  return (
    <ol
      {...props}
      data-agenda-title-focus={titleOnly || undefined}
      onFocus={({ target }) => setTitleOnly(revealCard(target))}
    />
  );
}
