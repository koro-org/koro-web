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
 * başlıktan sonra hidratlar; hidrasyon sonrası davranışı sınayan uçtan uca testler seçimden önce bunu bekler
 * (`AramaBaglantisi` `data-arama-hazir` gibi).
 *
 * Hidrasyondan önceki seçim (WEB-192): yavaş cihazda kullanıcı dinleyici bağlanmadan seçebilir; değer DOM'da kalır,
 * gönderim olmaz. Dinleyici bağlanınca, sunucunun çizdiği değerden (adresteki süzgeç: `defaultSelected` /
 * `defaultChecked`) ayrılmış bir `data-auto-submit` alanı varsa form bir kez gönderilir. Bu yalnız yeni açılan sayfada
 * olur: geri/ileri ve yenilemede tarayıcının geri yüklediği eski seçim (adresle çelişen) gönderilmez, alan adresteki
 * değere döner; bfcache'ten dönüşte (`pageshow` `persisted`) de aynı. Kontrol bileşen başına bir kez, form başına
 * tek gönderimle yapılır (bağımlılık değişince yeniden gönderim, iki işaretçili formda çift gönderim yok).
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
  const settled = useRef(false);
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
    // bfcache: gönderimden önceki seçim sayfayla birlikte donar; dönüşte sonuçlar adresteki süzgeçle çizilidir.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) resetToDefaults(form);
    };
    form.addEventListener('change', onChange);
    form.addEventListener('formdata', onFormData);
    window.addEventListener('pageshow', onPageShow);
    node.dataset.hazir = '';
    if (!settled.current) {
      settled.current = true;
      submitPendingChoice(form);
    }
    return () => {
      delete node.dataset.hazir;
      form.removeEventListener('change', onChange);
      form.removeEventListener('formdata', onFormData);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [dateParam, dropEmpty, draftName, draftInput]);
  return <span ref={marker} hidden />;
}

/** Sunucunun çizdiği (adresteki) seçenek; seçili `<option>` yoksa tarayıcı ilkini gösterir. */
function initialOption(select: HTMLSelectElement) {
  return [...select.options].find((option) => option.defaultSelected) ?? select.options[0];
}

/** Sunucunun çizdiği değerden ayrılmış `data-auto-submit` seçicileri ve onay kutuları. */
function changedAutoFields(form: HTMLFormElement) {
  return [...form.elements].filter(
    (field): field is HTMLSelectElement | HTMLInputElement =>
      field instanceof HTMLElement &&
      field.dataset.autoSubmit !== undefined &&
      ((field instanceof HTMLSelectElement &&
        !field.multiple &&
        initialOption(field)?.selected === false) ||
        (field instanceof HTMLInputElement &&
          field.type === 'checkbox' &&
          field.checked !== field.defaultChecked)),
  );
}

function resetToDefaults(form: HTMLFormElement) {
  for (const field of changedAutoFields(form)) {
    if (field instanceof HTMLSelectElement) {
      const initial = initialOption(field);
      if (initial) initial.selected = true;
    } else {
      field.checked = field.defaultChecked;
    }
  }
}

/** Belgenin nasıl açıldığı (`navigate` | `reload` | `back_forward` | `prerender`); ölçülemezse yeni açılış. */
function navigationType(): string {
  const [entry] =
    typeof performance.getEntriesByType === 'function'
      ? (performance.getEntriesByType('navigation') as PerformanceNavigationTiming[])
      : [];
  return entry?.type ?? 'navigate';
}

const submittedForms = new WeakSet<HTMLFormElement>();

function submitPendingChoice(form: HTMLFormElement) {
  if (submittedForms.has(form) || changedAutoFields(form).length === 0) return;
  const type = navigationType();
  if (type === 'back_forward' || type === 'reload') {
    // Tarayıcının form geri yüklemesi: eski seçim kullanıcının şimdiki isteği değil, adresle çelişmesin.
    resetToDefaults(form);
    return;
  }
  submittedForms.add(form);
  form.requestSubmit();
}
