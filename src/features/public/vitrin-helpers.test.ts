import { describe, expect, it } from 'vitest';

import { noticeOutline } from '@/features/legal/outline';

import { rankCities } from './city-options';
import { loadPages, MAX_PAGES, readPageCount } from './more-pages';

describe('readPageCount (WEB-112)', () => {
  it('1..MAX_PAGES; geçersiz değer 1, büyük değer sınırda', () => {
    expect(readPageCount({})).toBe(1);
    expect(readPageCount({ sayfa: '3' })).toBe(3);
    expect(readPageCount({ sayfa: ['2', '5'] })).toBe(2);
    for (const bad of ['0', '-1', '1.5', 'iki', '']) expect(readPageCount({ sayfa: bad })).toBe(1);
    expect(readPageCount({ sayfa: '999' })).toBe(MAX_PAGES);
  });
});

describe('loadPages', () => {
  const pages: Record<string, { items: number[]; nextCursor?: string }> = {
    '': { items: [1, 2], nextCursor: 'b' },
    b: { items: [3], nextCursor: 'c' },
    c: { items: [4] },
  };
  const load = async (cursor?: string) => pages[cursor ?? ''] ?? null;

  it('ilk N sayfayı sırayla birleştirir, kalan imleci verir', async () => {
    expect(await loadPages(load, { count: 1 })).toEqual({ items: [1, 2], nextCursor: 'b' });
    expect(await loadPages(load, { count: 2 })).toEqual({ items: [1, 2, 3], nextCursor: 'c' });
    expect(await loadPages(load, { count: 5 })).toEqual({ items: [1, 2, 3, 4] });
  });

  it('imleç verilirse yalnız o sayfa; ilk sayfa yoksa null', async () => {
    expect(await loadPages(load, { count: 3, cursor: 'b' })).toEqual({
      items: [3],
      nextCursor: 'c',
    });
    expect(await loadPages(load, { count: 2, cursor: 'yok' })).toBeNull();
  });
});

describe('rankCities', () => {
  it('çok kaydı olan önce, eşitlikte Türkçe sıra; boş atlanır; seçili ama olmayan sona', () => {
    expect(
      rankCities(['İzmir', 'Ankara', undefined, 'İstanbul', 'İzmir', 'Çorum', ''], 'Van').map(
        (o) => o.value,
      ),
    ).toEqual(['İzmir', 'Ankara', 'Çorum', 'İstanbul', 'Van']);
  });
});

describe('noticeOutline', () => {
  it('en üst düzey başlıklar, sıra numaralı çapa ve kaynak satırı; kod bloğu atlanır', () => {
    const md = [
      'Giriş paragrafı',
      '## **Veri** sorumlusu',
      'metin',
      '```',
      '## kod içinde',
      '```',
      '### Alt başlık',
      '## [Haklar](https://x.example) ##',
    ].join('\n');
    expect(noticeOutline(md, 'bolum')).toEqual({
      items: [
        { id: 'bolum-1', label: 'Veri sorumlusu' },
        { id: 'bolum-2', label: 'Haklar' },
      ],
      lines: { 2: 'bolum-1', 8: 'bolum-2' },
    });
  });

  it('başlıksız metinde yok', () => {
    expect(noticeOutline('düz metin\n\nikinci paragraf', 'bolum')).toBeNull();
  });
});
