'use client';

import { useEffect, useRef } from 'react';

import { aramaTaslagi } from './arama-taslagi';

/**
 * JS açıkken filtre çubuğunun satır içi `<select data-auto-submit>`'leri seçilince (ve `data-auto-submit`'li onay
 * kutuları değişince, WEB-187 "Yalnız takiptekiler") formu gönderir (DS `Cip`: "Uygula"
 * yok). JS'siz form aynı kalır ("Ara" düğmesi). Kendisi görünmez bir işaretçidir, formu `closest('form')` ile bulur.
 * `dropEmpty`: boş alanlar ("Tüm …" seçimi, boş arama) adrese yazılmaz (`?ara=x&sehir=&tur=` yerine `?ara=x`).
 * `draft`: başka formdaki arama kutusunda yazılmış ama gönderilmemiş metin bu formun gönderimine girer (filtre
 * penceresi; WEB-181, R-008 E7); gizli alanla taşınan eski aramanın yerini alır.
 * İşaretçideki `data-hazir` dinleyicilerin bağlandığını gösterir: liste sayfasının `loading.tsx` sınırı ana bölümü
 * başlıktan sonra hidratlar; uçtan uca testler seçimden önce bunu bekler (`AramaBaglantisi` `data-arama-hazir` gibi).
 */
export function FilterAutoSubmit({
  dateParam,
  dropEmpty = false,
  draft,
}: {
  dateParam?: string;
  dropEmpty?: boolean;
  draft?: { name: string; inputId: string };
}) {
  const draftName = draft?.name;
  const draftInput = draft?.inputId;
  const marker = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = marker.current;
    const form = node?.closest('form');
    if (!node || !form) return;
    const onChange = (event: Event) => {
      const target = event.target;
      const auto =
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLInputElement && target.type === 'checkbox');
      if (auto && target.dataset.autoSubmit !== undefined) {
        form.requestSubmit();
      }
    };
    // Penceredeki tarih alanları forma `form` ile dışarıdan da bağlanabilir.
    const onFormData = ({ formData }: FormDataEvent) => {
      if (draftName && draftInput) {
        const text = aramaTaslagi(document.getElementById(draftInput) as HTMLInputElement | null);
        if (text) formData.set(draftName, text);
        else if (text === '') formData.delete(draftName);
      }
      if (dropEmpty) {
        for (const [name, value] of [...formData.entries()]) {
          if (value === '') formData.delete(name);
        }
      }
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
    node.dataset.hazir = '';
    return () => {
      delete node.dataset.hazir;
      form.removeEventListener('change', onChange);
      form.removeEventListener('formdata', onFormData);
    };
  }, [dateParam, dropEmpty, draftName, draftInput]);
  return <span ref={marker} hidden />;
}
