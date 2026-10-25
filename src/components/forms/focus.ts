/**
 * Bağlandığı öğeye ilk görünüşünde odak verir: `ref={focusOnMount}`. Modül düzeyinde kararlı bir geri çağırma
 * olduğu için React onu her render'da yeniden çağırmaz (yalnız öğe takılınca). Adım/sonuç başlıklarında
 * (`tabIndex={-1}`) ekran okuyucuya yeni içeriği duyurmak için.
 */
export function focusOnMount(element: HTMLElement | null): void {
  element?.focus();
}
