import type { FieldValues } from 'react-hook-form';

/**
 * Kısmi güncelleme (PATCH) gövdesi: yalnız kullanıcının değiştirdiği üst düzey alanlar (`formState.dirtyFields`).
 * Değişmeyen alan gönderilmez; Go'nun denetim kaydı yalnız gerçekten değişeni görür, boş gönderim Go'da
 * `*.empty_patch` olur. Değerler Zod çıktısıdır (biçim dönüşümü yapılmış).
 */
export function dirtyValues<T extends FieldValues>(
  values: T,
  dirtyFields: Partial<Record<keyof T, unknown>>,
): Partial<T> {
  return Object.fromEntries(
    Object.entries(values).filter(([key]) => Boolean(dirtyFields[key as keyof T])),
  ) as Partial<T>;
}
