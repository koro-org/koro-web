import { describe, expect, it } from 'vitest';

import { listeIzgaraSinifi } from './liste-sayfasi';

describe('listeIzgaraSinifi (WEB-141)', () => {
  it('12 px aralık yalnız şirket satırlarında; üniversite ve kulüp kartları 16, 640 üstünde 24×20', () => {
    for (const columns of [3, 4] as const) {
      const classes = listeIzgaraSinifi(columns).split(' ');
      expect(classes).toEqual(expect.arrayContaining(['gap-4', 'sm:gap-x-5', 'sm:gap-y-6']));
      expect(classes).not.toContain('gap-3');
    }
    const company = listeIzgaraSinifi(3, true).split(' ');
    expect(company).toContain('gap-3');
    expect(company).not.toContain('sm:gap-x-5');
  });
});
