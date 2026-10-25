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

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  '#39': "'",
};

/**
 * Go'nun izin listesiyle temizlediği kısa HTML parçası (form açıklaması, alan yardımı) → düz metin. HTML basılmaz
 * (`dangerouslySetInnerHTML` yok); etiketler atılır, blok sonları boşluk olur, yaygın varlıklar çözülür, gerisi
 * olduğu gibi kalır (React metni kaçırır). Biçim (bağlantı, kalın) tasarımla birlikte bir işleyiciyle gelir.
 */
export function htmlToText(html: string | undefined | null): string | undefined {
  if (!html) return undefined;
  const text = html
    .replace(/<\s*(br|\/p|\/li|\/h[1-6])\b[^>]*>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (_, name: string) => ENTITIES[name] ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  return text || undefined;
}
