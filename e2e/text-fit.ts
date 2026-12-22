/** Sığmayan metnin türü (WEB-206). Kısaltılan metin (`…`) kusur sayılmaz: çoğu bilerek, tam hâli bağlantıda. */
export type FitIssue = {
  /**
   * `bölünen`: kelime ya da sayı ortasından alt satıra geçmiş ("Me/tin", "1.20/0").
   * `taşan`: metin çerçeveli ya da zeminli kutusunun (kart, çip) dışına çıkmış ya da tablo kabından geniş.
   * `kırpılan`: kutunun gizlediği yatay taşma. `ekran dışı`: görünür alanın dışında. `sayfa`: sayfa yana kayıyor.
   */
  kind: 'bölünen' | 'taşan' | 'kırpılan' | 'ekran dışı' | 'sayfa';
  text: string;
  /** Öğenin yeri: etiketi, sınıfları ve üst kutuları (hata iletisi için). */
  where: string;
};

/**
 * Görünen metni ölçer. Tarayıcıda çalışır (`page.evaluate`): kendi içinde kapalıdır, dışarıdan değer kullanmaz.
 *
 * Bölünmüş sayılmayanlar:
 * - tire, eğik çizgi ya da görünmez kesme yerinden (`<wbr>`, `&shy;`) geçen kelime,
 * - sayfanın içerik genişliğine tek başına sığmayan kelime,
 * - kendi satırına sığmayan e-posta ya da web adresi (sığıyorsa önce alt satıra geçmeli).
 */
export function measureTextFit(): FitIssue[] {
  const issues: FitIssue[] = [];
  const viewport = document.documentElement.clientWidth;
  const styles = new Map<Element, CSSStyleDeclaration>();
  const styleOf = (el: Element) => {
    let style = styles.get(el);
    if (!style) styles.set(el, (style = getComputedStyle(el)));
    return style;
  };
  const clean = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, 120);
  const ancestors = function* (el: Element | null) {
    for (let e = el; e && e !== document.body; e = e.parentElement) yield e;
  };
  const where = (el: Element) =>
    [...ancestors(el)]
      .slice(0, 5)
      .map((e) => {
        const names = (e.getAttribute('class') ?? '').split(/\s+/).filter(Boolean);
        const id = e.id ? `#${e.id}` : '';
        return `${e.tagName.toLowerCase()}${id}${names.length ? `.${names.slice(0, 6).join('.')}` : ''}`;
      })
      .join(' < ');
  const add = (kind: FitIssue['kind'], text: string, el: Element) =>
    issues.push({ kind, text: clean(text), where: where(el) });

  const isVisible = (el: Element) =>
    el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
    // Yalnız ekran okuyucuya yazılan metin (`sr-only`) 1 px'lik kırpılmış kutudadır.
    ![...ancestors(el)].some((e) => {
      const style = styleOf(e);
      if (style.clipPath === 'inset(50%)' || style.clip === 'rect(0px, 0px, 0px, 0px)') return true;
      const box = e.getBoundingClientRect();
      return style.overflow !== 'visible' && (box.width <= 1 || box.height <= 1);
    });
  const innerWidth = (el: Element) => {
    const style = styleOf(el);
    return el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  };
  const isInline = (el: Element) => /^(inline|contents)$/.test(styleOf(el).display);
  const blockOf = (el: Element) => [...ancestors(el)].find((e) => !isInline(e)) ?? el;
  /** Kısaltan kutu (`truncate`, `line-clamp`): taşması tasarımın kendisi. */
  const truncating = (el: Element) =>
    [...ancestors(el)].find((e) => {
      const style = styleOf(e);
      return (
        (style.textOverflow === 'ellipsis' && style.overflowX !== 'visible') ||
        !['', 'none'].includes(style.webkitLineClamp)
      );
    });
  const isFramed = (el: Element) => {
    const style = styleOf(el);
    return (
      parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth) > 0 ||
      !['transparent', 'rgba(0, 0, 0, 0)'].includes(style.backgroundColor) ||
      style.boxShadow !== 'none'
    );
  };

  const range = document.createRange();
  const boxesOf = (text: Text, start: number, end: number) => {
    range.setStart(text, start);
    range.setEnd(text, end);
    return [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5);
  };

  /** Satır değiştiren kelimenin parçaları; kurallı yerden geçiyorsa ya da tek satırdaysa boş. */
  const brokenParts = (text: Text, word: string, at: number) => {
    const parts: string[] = [];
    let width = 0;
    let from = 0;
    let previousTop: number | undefined;
    let allowed = true;
    for (let i = 0; i < word.length; i++) {
      const box = boxesOf(text, at + i, at + i + 1)[0];
      if (!box) continue;
      width += box.width;
      if (previousTop !== undefined && Math.abs(box.top - previousTop) > box.height / 2) {
        parts.push(word.slice(from, i));
        from = i;
        if (!/[-–—/\u00ad\u200b]/.test(word[i - 1]!)) allowed = false;
      }
      previousTop = box.top;
    }
    parts.push(word.slice(from));
    return { parts: allowed ? [] : parts, width };
  };

  const checkWords = (text: Text, el: Element, clamp: Element | undefined) => {
    for (const match of text.data.matchAll(/\S+/g)) {
      const word = match[0];
      const boxes = boxesOf(text, match.index, match.index + word.length);
      if (boxes.length < 2) continue;
      // Kısaltılan kutunun gösterilmeyen satırları ekranda yok.
      if (clamp && boxes[0]!.bottom > clamp.getBoundingClientRect().bottom + 2) continue;
      const { parts, width } = brokenParts(text, word, match.index);
      if (parts.length < 2) continue;
      const page = el.closest('[role="dialog"], main') ?? document.body;
      if (width > innerWidth(page)) continue;
      const isAddress = word.includes('@') || (/\p{L}\.\p{L}/u.test(word) && !word.includes('_'));
      if (isAddress && width > innerWidth(blockOf(el))) continue;
      add('bölünen', parts.join('/'), el);
    }
  };

  const checkOverflow = (text: Text, el: Element, boxes: DOMRect[]) => {
    const left = Math.min(...boxes.map((r) => r.left));
    const right = Math.max(...boxes.map((r) => r.right));
    for (const box of ancestors(el)) {
      const style = styleOf(box);
      if (/auto|scroll/.test(style.overflowX)) return; // kabın içinde kaydırılır
      if (style.display !== 'inline') {
        const edge = box.getBoundingClientRect();
        if (Math.max(edge.left - left, right - edge.right) > 1.5) {
          if (/hidden|clip/.test(style.overflowX)) return add('kırpılan', text.data, el);
          if (isFramed(box)) return add('taşan', text.data, el);
        }
      }
      if (style.position === 'fixed') break;
    }
    if (right > viewport + 1 || left < -1) add('ekran dışı', text.data, el);
  };

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const text = walker.currentNode as Text;
    const el = text.parentElement;
    if (!text.data.trim() || !el) continue;
    if (/^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|OPTION|TITLE)$/.test(el.tagName) || !isVisible(el)) {
      continue;
    }
    const boxes = boxesOf(text, 0, text.data.length);
    if (boxes.length === 0) continue;
    const clamp = truncating(el);
    if (new Set(boxes.map((r) => Math.round(r.top))).size > 1) checkWords(text, el, clamp);
    if (!clamp) checkOverflow(text, el, boxes);
  }

  // Tablo kabından genişse son sütun kartın boşluğuna girer ya da yandaki kartın altında kalır; metin henüz çerçevenin
  // içindeyken de yakalanır.
  for (const table of document.querySelectorAll('table')) {
    const parent = table.parentElement!;
    if (!isVisible(table) || /auto|scroll/.test(styleOf(parent).overflowX)) continue;
    const over = table.getBoundingClientRect().width - innerWidth(parent);
    if (over > 1.5) add('taşan', `tablo kabından ${Math.round(over)} px geniş`, table);
  }

  const extra = document.documentElement.scrollWidth - viewport;
  if (extra > 0) add('sayfa', `${extra} px yana kayıyor`, document.body);
  return issues;
}
