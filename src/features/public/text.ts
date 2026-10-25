/** Görünen metin yardımcıları (saf). */

/** Boşlukları sadeleştirir; `max` karakteri aşarsa kelime sınırında keser ve `…` ekler. Boş metin → undefined. */
export function summarize(text: string | undefined | null, max = 160): string | undefined {
  const clean = (text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return undefined;
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/**
 * Yalnız `https:` (ve istenirse `mailto:`) bağlantıları geçirir; diğerleri (javascript:, http:, göreli) `undefined`.
 * Go zaten https ister; bu, sayfaya giden her dış bağlantı için ikinci emniyettir.
 */
export function safeExternalUrl(
  value: string | undefined | null,
  { mailto = false }: { mailto?: boolean } = {},
): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && url.host && !url.username && !url.password)
      return url.toString();
    if (mailto && url.protocol === 'mailto:') return url.toString();
  } catch {
    // geçersiz URL
  }
  return undefined;
}
