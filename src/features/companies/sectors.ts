import type { CompanySectorDTO } from '@/lib/api/generated/model';

/**
 * Şirket sektörleri (BE-243/BE-247 `listCompanySectors`; WEB-129) — saf; okuma `loadCompanySectors` (`data.ts`). Liste
 * ve adlar yalnız Go'dan gelir, kodda sabitlenmez. Katalogdan önce kaydolmuş şirketin serbest kodu (ör. `yazilim`)
 * katalogda bulunmaz: herkese açık yüzde adı yazılmaz, ayarlarda olduğu gibi söylenir.
 */
export type SectorOption = { value: string; label: string };

/** Her şeyi toplayan sektör; iki dilde de sonda. */
const OTHER = 'other';

/** Okurun dilinde ad, ada göre sıralı, "Diğer" sonda (Go yalnız Türkçe sırayı verir). */
export function toSectorOptions(
  items: readonly CompanySectorDTO[],
  locale: string,
): SectorOption[] {
  return items
    .map((s) => ({ value: s.code, label: locale === 'tr' ? s.name_tr : s.name_en }))
    .sort(
      (a, b) =>
        Number(a.value === OTHER) - Number(b.value === OTHER) ||
        a.label.localeCompare(b.label, locale),
    );
}

/** Kodun adı; kod yoksa ya da katalogda değilse `undefined`. */
export function sectorName(
  options: readonly SectorOption[],
  code: string | undefined,
): string | undefined {
  return code ? options.find((option) => option.value === code)?.label : undefined;
}
