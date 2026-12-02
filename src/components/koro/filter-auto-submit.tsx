'use client';

import { useEffect, useRef } from 'react';

/**
 * JS açıkken filtre çubuğunun satır içi `<select data-auto-submit>`'leri seçilince formu gönderir (DS `Cip`: "Uygula"
 * yok). JS'siz form aynı kalır ("Ara" düğmesi). Kendisi görünmez bir işaretçidir, formu `closest('form')` ile bulur.
 */
export function FilterAutoSubmit() {
  const marker = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const form = marker.current?.closest('form');
    if (!form) return;
    const onChange = (event: Event) => {
      if (
        event.target instanceof HTMLSelectElement &&
        event.target.dataset.autoSubmit !== undefined
      ) {
        form.requestSubmit();
      }
    };
    form.addEventListener('change', onChange);
    return () => form.removeEventListener('change', onChange);
  }, []);
  return <span ref={marker} hidden />;
}
