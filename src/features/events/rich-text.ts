import { safeExternalUrl } from '@/features/public/text';

/**
 * Etkinlik açıklaması (Tiptap JSON) → sayfada render edilecek kapalı ağaç. Go girdiyi izin listesiyle temizler
 * (paragraf, başlık 2–3, liste, alıntı, kalın, italik, https bağlantı); burada da yalnız bu düğümler geçer, gerisi
 * düşer (HTML üretilmez; React metni kaçırır). Derinlik ve düğüm sayısı sınırlı (Go: ≤ 8 derinlik, ≤ 2000 düğüm).
 */
export type RichInline =
  { type: 'text'; text: string; bold?: true; italic?: true; href?: string } | { type: 'break' };

export type RichBlock =
  | { type: 'paragraph'; content: RichInline[] }
  | { type: 'heading'; level: 2 | 3; content: RichInline[] }
  | { type: 'list'; ordered: boolean; start?: number; items: RichBlock[][] }
  | { type: 'quote'; content: RichBlock[] };

type Node = {
  type?: unknown;
  text?: unknown;
  content?: unknown;
  attrs?: { level?: unknown; start?: unknown };
  marks?: unknown;
};

const MAX_DEPTH = 10;
const MAX_NODES = 2000;

function children(node: Node): Node[] {
  return Array.isArray(node.content)
    ? node.content.filter((c): c is Node => !!c && typeof c === 'object')
    : [];
}

export function toRichBlocks(doc: unknown): RichBlock[] {
  if (!doc || typeof doc !== 'object' || (doc as Node).type !== 'doc') return [];
  let budget = MAX_NODES;

  const inlines = (node: Node): RichInline[] => {
    const out: RichInline[] = [];
    for (const child of children(node)) {
      if (--budget < 0) break;
      if (child.type === 'hardBreak') out.push({ type: 'break' });
      if (child.type !== 'text' || typeof child.text !== 'string' || !child.text) continue;
      const item: RichInline & { type: 'text' } = { type: 'text', text: child.text };
      for (const mark of Array.isArray(child.marks) ? child.marks : []) {
        const m = mark as { type?: unknown; attrs?: { href?: unknown } };
        if (m.type === 'bold') item.bold = true;
        if (m.type === 'italic') item.italic = true;
        if (m.type === 'link' && typeof m.attrs?.href === 'string') {
          const href = safeExternalUrl(m.attrs.href, { mailto: true });
          if (href) item.href = href;
        }
      }
      out.push(item);
    }
    return out;
  };

  const blocks = (node: Node, depth: number): RichBlock[] => {
    if (depth > MAX_DEPTH) return [];
    const out: RichBlock[] = [];
    for (const child of children(node)) {
      if (--budget < 0) break;
      switch (child.type) {
        case 'paragraph':
          out.push({ type: 'paragraph', content: inlines(child) });
          break;
        case 'heading':
          out.push({
            type: 'heading',
            level: child.attrs?.level === 3 ? 3 : 2,
            content: inlines(child),
          });
          break;
        case 'bulletList':
        case 'orderedList': {
          const start = child.attrs?.start;
          out.push({
            type: 'list',
            ordered: child.type === 'orderedList',
            ...(child.type === 'orderedList' && typeof start === 'number' && start !== 1
              ? { start }
              : {}),
            items: children(child)
              .filter((li) => li.type === 'listItem')
              .map((li) => blocks(li, depth + 1)),
          });
          break;
        }
        case 'blockquote':
          out.push({ type: 'quote', content: blocks(child, depth + 1) });
          break;
      }
    }
    return out;
  };

  return blocks(doc as Node, 0);
}

/** Düz metin (meta açıklama yedeği). */
export function richPlainText(blocks: RichBlock[]): string {
  const inline = (xs: RichInline[]) => xs.map((x) => (x.type === 'text' ? x.text : ' ')).join('');
  return blocks
    .map((b) => {
      if (b.type === 'list') return b.items.map(richPlainText).join(' ');
      if (b.type === 'quote') return richPlainText(b.content);
      return inline(b.content);
    })
    .join(' ');
}
