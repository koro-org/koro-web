import { z } from 'zod';

/**
 * Form şemaları Orval'ın ürettiği gövde şemalarından kurulur (`@/lib/api/generated/zod/...`); kural kopyalanmaz.
 * Bu iki yardımcı yalnız HTML formunun doğasından gelen farkı kapatır:
 *
 * - `filled`: sözleşmede **zorunlu** olan metin alanı (OpenAPI `required`) formda boş bırakılamaz. Sözleşme
 *   `""`yi kabul edebilir (alan var sayılır); boş gönderim yine Go'da reddedilir ama gereksiz istek ve hız sınırı
 *   harcanmasın diye istemcide de durdurulur.
 * - `blankAsUndefined`: **isteğe bağlı** alanda boş input "değer yok" demektir (ör. `birth_date: ''` →
 *   gönderilmez); aksi hâlde `z.iso.date()` gibi biçim kuralı boş metni hata sayar.
 *
 * Asıl doğrulama her zaman Go'dadır; buradaki kurallar yalnız kullanıcıya erken geri bildirimdir.
 */
export function filled(schema: z.ZodString): z.ZodString {
  return schema.min(1);
}

export function blankAsUndefined<T extends z.ZodType>(schema: T) {
  return z.preprocess((value) => (value === '' ? undefined : value), schema);
}

/**
 * Onay kutusu grubunun (`ChoiceGroup`) değeri her zaman dizi: react-hook-form tek kutulu grupta dizi yerine değer ya
 * da `false` verir, hiç seçim yoksa `false`/`undefined`.
 */
export function choiceArray<T extends z.ZodType>(schema: T) {
  return z.preprocess(
    (value) => (Array.isArray(value) ? value : typeof value === 'string' ? [value] : []),
    schema,
  );
}
