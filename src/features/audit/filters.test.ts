import { describe, expect, it } from 'vitest';

import { auditFilter, todayIn } from './filters';

describe('denetim kaydı süzgeci', () => {
  const today = '2026-10-26';

  it('varsayılan son 30 gün (bugün dahil)', () => {
    expect(auditFilter({}, today)).toEqual({
      from: '2026-09-27',
      to: today,
      action: undefined,
      invalid: false,
    });
  });

  it('geçerli aralık ve eylem adı korunur; bitiş yoksa bugün', () => {
    expect(
      auditFilter(
        { baslangic: '2026-01-01', bitis: '2026-02-01', islem: 'orgs.member.remove' },
        today,
      ),
    ).toEqual({
      from: '2026-01-01',
      to: '2026-02-01',
      action: 'orgs.member.remove',
      invalid: false,
    });
    expect(auditFilter({ baslangic: '2026-10-01' }, today).to).toBe(today);
  });

  it('geçersiz tarih, ters sıra ya da 366 günden uzun aralık → varsayılan + uyarı', () => {
    for (const search of [
      { baslangic: '2026-02-30' },
      { baslangic: '26-10-01' },
      { baslangic: '2026-10-20', bitis: '2026-10-01' },
      { baslangic: '2025-01-01', bitis: '2026-01-03' },
    ]) {
      const f = auditFilter(search, today);
      expect(f.invalid).toBe(true);
      expect(f.from).toBe('2026-09-27');
    }
    expect(auditFilter({ baslangic: '2025-01-01', bitis: '2026-01-02' }, today).invalid).toBe(
      false,
    );
  });

  it('biçim dışı eylem adı API’ye gitmez', () => {
    const f = auditFilter({ islem: 'DROP TABLE' }, today);
    expect(f.action).toBeUndefined();
    expect(f.invalid).toBe(true);
  });

  it('bugün İstanbul gününe göre', () => {
    expect(todayIn(new Date('2026-10-25T21:30:00Z'))).toBe('2026-10-26');
    expect(todayIn(new Date('2026-10-25T20:30:00Z'))).toBe('2026-10-25');
  });
});
