/**
 * Hukuki metnin içindekiler listesi (koro-design S1 B29 `koro-icindekiler`; WEB-112). Metin koda yazılmaz (Go'nun
 * `body_md`'si): bölüm başlıkları markdown'ın en üst düzey ATX başlıklarından (`#`, yoksa `##` …) okunur. Kod bloğu
 * içindeki `#` satırları sayılmaz. Bağlantı hedefi sıra numarasıyla (`<önek>-<n>`; Türkçe karakter sorunu yok);
 * `lines` (kaynak satırı → kimlik) `NoticeBody anchors`'a verilir, başlık o kimlikle çizilir.
 */
export type OutlineItem = { id: string; label: string };
export type NoticeOutline = { items: OutlineItem[]; lines: Record<number, string> };

const ATX = /^ {0,3}(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;

/** Satır içi markdown'ı düz metne indirir (vurgu, kod, bağlantı); içindekiler bağlantı metni içindir. */
function plain(text: string): string {
  return text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_~`]+/g, '')
    .replace(/\\(.)/g, '$1')
    .trim();
}

export function noticeOutline(markdown: string, prefix: string): NoticeOutline | null {
  const headings: { depth: number; label: string; line: number }[] = [];
  let fence: string | null = null;
  for (const [index, line] of markdown.split(/\r?\n/).entries()) {
    const marker = FENCE.exec(line)?.[1];
    if (marker) {
      if (!fence) fence = marker[0]!;
      else if (marker[0] === fence) fence = null;
      continue;
    }
    if (fence) continue;
    const match = ATX.exec(line);
    if (match) headings.push({ depth: match[1]!.length, label: plain(match[2]!), line: index + 1 });
  }
  if (headings.length === 0) return null;
  const depth = Math.min(...headings.map((h) => h.depth));
  const top = headings.filter((h) => h.depth === depth);
  return {
    items: top.map((h, index) => ({ id: `${prefix}-${index + 1}`, label: h.label })),
    lines: Object.fromEntries(top.map((h, index) => [h.line, `${prefix}-${index + 1}`])),
  };
}
