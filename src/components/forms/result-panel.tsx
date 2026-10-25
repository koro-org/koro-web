'use client';

import { type ReactNode, useId } from 'react';

import { focusOnMount } from './focus';

/**
 * Gönderim sonucu (ör. "e-postanı kontrol et"): formun yerine geçer, başlığı odak alır ve `role="status"` ile
 * duyurulur. Sızıntısız akışlarda (kayıt, parola sıfırlama isteği) metin her durumda aynıdır.
 */
export function ResultPanel({ title, children }: { title: ReactNode; children?: ReactNode }) {
  const titleId = useId();
  return (
    <section role="status" aria-labelledby={titleId}>
      <h2 id={titleId} tabIndex={-1} ref={focusOnMount}>
        {title}
      </h2>
      {children}
    </section>
  );
}
