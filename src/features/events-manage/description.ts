/**
 * Etkinlik açıklaması (Go: Tiptap JSON; paragraf, başlık 2–3, liste, alıntı, kalın, italik, https bağlantı) ↔ düz
 * metin (stilsiz düzenleyici; WEB-010). Zengin düzenleyici tasarımla gelir; o zamana kadar:
 *
 * - düz metin: boş satırla ayrılan bloklar paragraf, tek satır sonu `hardBreak`;
 * - yalnız paragraf + işaretsiz metinden oluşan belge `plain`'dir; zengin belge (başlık, liste, kalın, bağlantı …)
 *   metne çevrilip gösterilir ama **değiştirilmedikçe gönderilmez** (PATCH yalnız değişen alanı taşır); düzenlenirse
 *   biçim kaybolur ve form bunu önceden söyler (veri kaybı kullanıcının bilgisi dışında olmaz).
 *
 * Saf; birim testli. Go girdiyi yine izin listesiyle temizler.
 */
type Node = { type?: unknown; text?: unknown; content?: unknown; marks?: unknown };

export type TiptapDoc = { type: 'doc'; content: Node[] };

const children = (node: Node): Node[] =>
  Array.isArray(node.content)
    ? node.content.filter((c): c is Node => !!c && typeof c === 'object')
    : [];

function inlineText(node: Node): string {
  return children(node)
    .map((child) => {
      if (child.type === 'hardBreak') return '\n';
      if (child.type === 'text' && typeof child.text === 'string') return child.text;
      return inlineText(child);
    })
    .join('');
}

function blockTexts(node: Node): string[] {
  return children(node).flatMap((child) => {
    if (child.type === 'paragraph' || child.type === 'heading') return [inlineText(child)];
    return blockTexts(child);
  });
}

function isPlainInline(node: Node): boolean {
  return children(node).every(
    (c) =>
      c.type === 'hardBreak' ||
      (c.type === 'text' && (!Array.isArray(c.marks) || c.marks.length === 0)),
  );
}

export function descriptionToText(doc: unknown): { text: string; plain: boolean } {
  if (!doc || typeof doc !== 'object' || (doc as Node).type !== 'doc') {
    return { text: '', plain: true };
  }
  const root = doc as Node;
  const plain = children(root).every((c) => c.type === 'paragraph' && isPlainInline(c));
  return { text: blockTexts(root).join('\n\n').trim(), plain };
}

export function textToDescription(text: string): TiptapDoc | undefined {
  const blocks = text
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);
  if (blocks.length === 0) return undefined;
  return {
    type: 'doc',
    content: blocks.map((block) => ({
      type: 'paragraph',
      content: block.split('\n').flatMap((line, i) => {
        const text = line.length > 0 ? [{ type: 'text', text: line }] : [];
        return i === 0 ? text : [{ type: 'hardBreak' }, ...text];
      }),
    })),
  };
}
