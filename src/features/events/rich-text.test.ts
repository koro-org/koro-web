import { describe, expect, it } from 'vitest';

import { richPlainText, toRichBlocks } from './rich-text';

const text = (t: string, marks?: object[]) => ({
  type: 'text',
  text: t,
  ...(marks ? { marks } : {}),
});

describe('toRichBlocks (Tiptap izin listesi)', () => {
  it('izinli düğüm ve işaretleri taşır', () => {
    const blocks = toRichBlocks({
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 3 }, content: [text('Program')] },
        {
          type: 'paragraph',
          content: [
            text('Kalın', [{ type: 'bold' }]),
            { type: 'hardBreak' },
            text('bağlantı', [{ type: 'link', attrs: { href: 'https://ornek.org/a' } }]),
          ],
        },
        {
          type: 'orderedList',
          attrs: { start: 3 },
          content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [text('bir')] }] }],
        },
        { type: 'blockquote', content: [{ type: 'paragraph', content: [text('alıntı')] }] },
      ],
    });
    expect(blocks).toEqual([
      { type: 'heading', level: 3, content: [{ type: 'text', text: 'Program' }] },
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Kalın', bold: true },
          { type: 'break' },
          { type: 'text', text: 'bağlantı', href: 'https://ornek.org/a' },
        ],
      },
      {
        type: 'list',
        ordered: true,
        start: 3,
        items: [[{ type: 'paragraph', content: [{ type: 'text', text: 'bir' }] }]],
      },
      {
        type: 'quote',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'alıntı' }] }],
      },
    ]);
  });

  it('bilinmeyen düğüm ve tehlikeli bağlantı düşer', () => {
    const blocks = toRichBlocks({
      type: 'doc',
      content: [
        { type: 'image', attrs: { src: 'https://x/y.png' } },
        { type: 'codeBlock', content: [text('<script>')] },
        {
          type: 'paragraph',
          content: [
            text('x', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }]),
            text('y', [{ type: 'link', attrs: { href: 'http://duz.example' } }]),
            text('z', [{ type: 'underline' }]),
          ],
        },
      ],
    });
    expect(blocks).toEqual([
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'x' },
          { type: 'text', text: 'y' },
          { type: 'text', text: 'z' },
        ],
      },
    ]);
  });

  it('doc olmayan girdi boş', () => {
    expect(toRichBlocks(undefined)).toEqual([]);
    expect(toRichBlocks({ type: 'paragraph' })).toEqual([]);
    expect(toRichBlocks('metin')).toEqual([]);
  });

  it('düğüm sayısı sınırlı', () => {
    const content = Array.from({ length: 5000 }, () => ({
      type: 'paragraph',
      content: [text('a')],
    }));
    expect(toRichBlocks({ type: 'doc', content }).length).toBeLessThan(2000);
  });

  it('düz metin', () => {
    const blocks = toRichBlocks({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [text('Merhaba'), { type: 'hardBreak' }, text('dünya')] },
        {
          type: 'bulletList',
          content: [
            { type: 'listItem', content: [{ type: 'paragraph', content: [text('madde')] }] },
          ],
        },
      ],
    });
    expect(richPlainText(blocks).replace(/\s+/g, ' ')).toBe('Merhaba dünya madde');
  });
});
