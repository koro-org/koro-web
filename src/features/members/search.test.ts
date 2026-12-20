import { describe, expect, it } from 'vitest';

import { foldName, matchesName } from './search';

describe('üye adı araması (WEB-177, kulup-uyeler)', () => {
  it('Türkçe büyük/küçük harf ve aksan farkını yok sayar', () => {
    expect(foldName('  IŞIK   Çağlar ')).toBe('isik caglar');
    expect(matchesName('Deniz Yılmaz', 'yilmaz')).toBe(true);
    expect(matchesName('Deniz Yılmaz', 'YILMAZ')).toBe(true);
    expect(matchesName('İrem Öztürk', 'irem oz')).toBe(true);
    expect(matchesName('Ece Kaya', 'deniz')).toBe(false);
  });

  it('boş arama herkesi eşler', () => {
    expect(matchesName('Ece Kaya', '   ')).toBe(true);
  });
});
