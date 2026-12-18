import { describe, expect, it } from 'vitest';

import { readClubFilters } from '@/features/clubs/filters';
import { readCompanyFilters } from '@/features/companies/filters';
import { EVENT_FILTER_PARAMS, readEventFilters } from '@/features/events/filters';
import { hasSensitiveQuery } from '@/lib/security/sensitive-query';

import {
  compactFilters,
  filterDay,
  filterText,
  filterUuid,
  hasFilterParam,
  listFilterQuery,
  orderedDays,
} from './list-filters';

const UUID = '0192f0a4-1111-7000-8000-000000000009';

describe('süzgeç okuyucuları (Go’nun reddettiği değer yok sayılır)', () => {
  it('serbest metin: kırpma, NFC, kod noktası sınırı, ilk değer', () => {
    const read = (value: string | string[]) => filterText({ a: value }, 'a', { min: 2, max: 5 });
    expect(read('  ab ')).toBe('ab');
    expect(read(['ab', 'cd'])).toBe('ab');
    expect(read('a')).toBeUndefined();
    expect(read('   ')).toBeUndefined();
    expect(read('abcdef')).toBeUndefined();
    expect(read('😀')).toBeUndefined(); // tek kod noktası, iki UTF-16 birimi
    expect(read('😀😀😀')).toBe('😀😀😀');
    expect(read('i̇s')).toBe('i̇s');
    expect(read('Café')).toBe('Café');
    expect(filterText({}, 'a', { max: 5 })).toBeUndefined();
  });

  it('denetim ve yön karakterli metin yok sayılır (Go 422 verirdi)', () => {
    for (const value of ['a\u0000b', 'a\nb', 'a‮b', 'a​b']) {
      expect(filterText({ a: value }, 'a', { max: 10 })).toBeUndefined();
    }
  });

  it('kimlik: biçim dışı yok', () => {
    expect(filterUuid({ a: UUID }, 'a')).toBe(UUID);
    expect(filterUuid({ a: 'x' }, 'a')).toBeUndefined();
    expect(filterUuid({ a: `${UUID}&limit=1` }, 'a')).toBeUndefined();
  });

  it('gün: takvimde gerçek, yıl makul', () => {
    expect(filterDay({ a: '2026-02-28' }, 'a')).toBe('2026-02-28');
    expect(filterDay({ a: '2028-02-29' }, 'a')).toBe('2028-02-29');
    for (const value of [
      '2026-02-31',
      '2026-13-01',
      '0000-01-01',
      '2026-1-1',
      '2026-11-01T10:00',
    ]) {
      expect(filterDay({ a: value }, 'a'), value).toBeUndefined();
    }
  });

  it('ters aralık düzeltilir; tek gün ve tek uç olduğu gibi', () => {
    expect(orderedDays('2026-12-01', '2026-11-01')).toEqual({
      from: '2026-11-01',
      to: '2026-12-01',
    });
    expect(orderedDays('2026-11-01', '2026-11-01')).toEqual({
      from: '2026-11-01',
      to: '2026-11-01',
    });
    expect(orderedDays(undefined, '2026-11-01')).toEqual({ from: undefined, to: '2026-11-01' });
  });
});

describe('etkinlik süzgeçleri', () => {
  it('adres → Go parametresi → adres', () => {
    const search = {
      ara: 'robotik',
      kategori: 'workshop',
      bicim: 'online',
      sehir: 'Ankara',
      universite: UUID,
      kulup: 'robotik',
      baslangic: '2026-11-01',
      bitis: '2026-12-01',
      sonraki: 'imlec',
    };
    const filters = readEventFilters(search);
    expect(filters).toEqual({
      q: 'robotik',
      category: 'workshop',
      format: 'online',
      city: 'Ankara',
      university_id: UUID,
      club: 'robotik',
      starts_from: '2026-11-01',
      starts_to: '2026-12-01',
    });
    const { sonraki: _cursor, ...withoutCursor } = search;
    expect(listFilterQuery(filters, EVENT_FILTER_PARAMS)).toEqual(withoutCursor);
  });

  it('boş form ve geçersiz değerler: süzgeç yok', () => {
    expect(
      readEventFilters({
        ara: '',
        kategori: 'gecersiz',
        bicim: '',
        sehir: ' ',
        universite: 'x',
        kulup: 'a',
        baslangic: '2026-02-31',
        bitis: '',
      }),
    ).toEqual({});
  });

  it('süzgeç nesnesi önbellek anahtarı için kararlı: sıra adresten bağımsız, tanımsız alan yok', () => {
    const a = readEventFilters({ ara: 'ab', sehir: 'Van' });
    const b = readEventFilters({ sehir: 'Van', ara: 'ab', kategori: 'gecersiz' });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(Object.keys(a)).toEqual(['q', 'city']);
    expect(Object.keys(compactFilters({ a: undefined, b: 1 }))).toEqual(['b']);
  });

  it('ters tarih aralığı Go’ya düzeltilmiş gider', () => {
    expect(readEventFilters({ baslangic: '2026-12-01', bitis: '2026-11-01' })).toEqual({
      starts_from: '2026-11-01',
      starts_to: '2026-12-01',
    });
  });
});

describe('kulüp ve şirket süzgeçleri', () => {
  it('kulüp: q, üniversite, kategori, sahiplenme', () => {
    expect(
      readClubFilters({
        ara: 'satranç',
        universite: UUID,
        kategori: 'technology',
        sahiplenme: 'false',
      }),
    ).toEqual({ q: 'satranç', university_id: UUID, category: 'technology', claimed: 'false' });
    expect(readClubFilters({ kategori: 'workshop', sahiplenme: 'evet' })).toEqual({});
  });

  it('şirket: q, şehir ve sektör; katalogda olmayan sektör düşer', () => {
    const sectors = ['software', 'other'];
    expect(
      readCompanyFilters(
        { ara: 'acme', sehir: 'İzmir', sektor: 'software', kategori: 'x' },
        sectors,
      ),
    ).toEqual({ q: 'acme', city: 'İzmir', sector_code: 'software' });
    expect(readCompanyFilters({ sektor: 'yazilim' }, sectors)).toEqual({});
  });
});

describe('adres', () => {
  it('süzgeç parametresi varsa (boş olsa da) dizine girmez', () => {
    expect(hasFilterParam({ ara: '' }, ['ara'])).toBe(true);
    expect(hasFilterParam({ sonraki: 'x' }, ['ara'])).toBe(false);
  });

  it('süzgeç parametre adları hassas sorgu taramasına takılmaz (proxy 303 ile süzgeci silmez)', () => {
    const params = new URLSearchParams(
      Object.values(EVENT_FILTER_PARAMS).map((name) => [name, 'x']),
    );
    params.append('sahiplenme', 'true');
    expect(hasSensitiveQuery(params)).toBe(false);
  });
});
