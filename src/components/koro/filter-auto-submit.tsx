'use client';

import { useEffect, useRef } from 'react';

/**
 * JS açıkken filtre çubuğunun satır içi `<select data-auto-submit>`'leri seçilince formu gönderir (DS `Cip`: "Uygula"
 * yok). JS'siz form aynı kalır ("Ara" düğmesi). Kendisi görünmez bir işaretçidir, formu `closest('form')` ile bulur.
 */
export function FilterAutoSubmit({ dateParam }: { dateParam?: string }) {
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
    // Penceredeki tarih alanları forma `form` ile dışarıdan da bağlanabilir.
    const onFormData = ({ formData }: FormDataEvent) => {
      if (!dateParam || !formData.has(dateParam)) return;
      for (const field of form.elements) {
        if (field instanceof HTMLInputElement && field.type === 'date' && field.value) {
          formData.delete(dateParam);
          break;
        }
      }
    };
    form.addEventListener('change', onChange);
    form.addEventListener('formdata', onFormData);
    return () => {
      form.removeEventListener('change', onChange);
      form.removeEventListener('formdata', onFormData);
    };
  }, [dateParam]);
  return <span ref={marker} hidden />;
}
