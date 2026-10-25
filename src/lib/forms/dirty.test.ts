import { describe, expect, it } from 'vitest';

import { dirtyValues } from './dirty';

describe('dirtyValues', () => {
  it('yalnız değişen üst düzey alanları döndürür', () => {
    expect(
      dirtyValues(
        { first_name: 'Deniz', last_name: 'Örnek', locale: 'tr-TR' },
        { last_name: true, locale: false },
      ),
    ).toEqual({ last_name: 'Örnek' });
  });

  it('iç içe alanın değişmesi (nesne) de değişiklik sayılır; boş metin gönderilir (temizleme)', () => {
    expect(dirtyValues({ about: '', items: [1] }, { about: true, items: [true] })).toEqual({
      about: '',
      items: [1],
    });
  });

  it('değişiklik yoksa boş nesne', () => {
    expect(dirtyValues({ a: 1 }, {})).toEqual({});
  });
});
