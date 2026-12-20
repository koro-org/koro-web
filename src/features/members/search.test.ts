import { describe, expect, it } from 'vitest';

import { foldName, memberSearchInput } from './search';

describe('üye adı araması (WEB-177 → WEB-190)', () => {
  it('Türkçe büyük/küçük harf, aksan ve biçim karakterlerini katlar', () => {
    expect(foldName('  IŞIK   Çağlar ')).toBe('isik caglar');
    expect(foldName('İrem Öztürk')).toBe('irem ozturk');
    expect(foldName('a\u200bb')).toBe('ab');
  });

  it('Go’nun q kuralı: boş → arama yok, tek harf → kısa, iki harften sonra boşlukları tekleşmiş sorgu', () => {
    expect(memberSearchInput('   ')).toEqual({ kind: 'none' });
    expect(memberSearchInput(' a ')).toEqual({ kind: 'short' });
    // Yalnız birleşik işaret ya da sıfır genişlikli karakterle tek harf de kısadır (Go 422 `body.q` verirdi).
    expect(memberSearchInput('\u0301\u0301')).toEqual({ kind: 'none' });
    expect(memberSearchInput('a\u200b')).toEqual({ kind: 'short' });
    expect(memberSearchInput('a b')).toEqual({ kind: 'query', q: 'a b' });
    expect(memberSearchInput('  Yılmaz   Ayşe ')).toEqual({ kind: 'query', q: 'Yılmaz Ayşe' });
  });

  it('en çok 100 karakter gönderilir', () => {
    const input = memberSearchInput('ş'.repeat(150));
    expect(input.kind === 'query' && Array.from(input.q)).toHaveLength(100);
  });
});
