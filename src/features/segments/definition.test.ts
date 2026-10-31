import { describe, expect, it } from 'vitest';

import {
  CLASS_YEARS,
  companySegmentSchema,
  DEFINITION_ERROR_KEYS,
  definitionValues,
  dimensionCount,
  MAX_DIMENSIONS,
  preservedDimensions,
  segmentPatch,
  targetingStartsFrom,
  toDefinition,
} from './definition';

const E1 = '0190a000-0000-7000-8000-00000000e001';
const E2 = '0190a000-0000-7000-8000-00000000e002';

describe('şirket segmentinin tanımı (WEB-046)', () => {
  it('boyut sayısı: boş olmayan diziler; event_attended boyut değildir', () => {
    expect(dimensionCount({})).toBe(0);
    expect(dimensionCount({ year: [1], event: [E1], event_attended: true })).toBe(2);
    expect(dimensionCount({ uni: ['u'], dept: ['d'], year: [2], club: ['c'], event: [E1] })).toBe(
      5,
    );
    expect(dimensionCount({ uni: [], year: [3] })).toBe(1);
    expect(MAX_DIMENSIONS).toBe(4);
    expect(CLASS_YEARS).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('form → gövde: sınıf tamsayı ve sıralı; yalnız katılanlar yalnız etkinlikle; korunan boyutlar aynen', () => {
    expect(toDefinition({ year: ['3', '1'], event: [], event_attended: true })).toEqual({
      year: [1, 3],
    });
    expect(toDefinition({ year: [], event: [E1], event_attended: true }, { uni: ['u'] })).toEqual({
      uni: ['u'],
      event: [E1],
      event_attended: true,
    });
    expect(toDefinition({ year: [], event: [E1], event_attended: false })).toEqual({
      event: [E1],
    });
    const back = definitionValues({ year: [2], event: [E1], event_attended: true, club: ['c'] });
    expect(back).toEqual({ year: ['2'], event: [E1], event_attended: true });
    expect(preservedDimensions({ club: ['c'], year: [2], uni: [] })).toEqual({ club: ['c'] });
  });

  it('en az bir, en çok dört boyut (korunanlar dahil); hata tanımın kendisinde', () => {
    const issues = (preserved: object, definition: object) => {
      const r = companySegmentSchema(preserved).safeParse({
        name: 'Hedef kitle',
        definition: { year: [], event: [], event_attended: false, ...definition },
      });
      return r.success ? [] : r.error.issues.map((i) => [i.path.join('.'), i.message]);
    };
    expect(issues({}, {})).toEqual([['definition', DEFINITION_ERROR_KEYS.none]]);
    expect(issues({}, { year: ['1'], event: [E1] })).toEqual([]);
    expect(issues({ uni: ['u'], dept: ['d'], club: ['c'] }, { year: ['1'] })).toEqual([]);
    expect(issues({ uni: ['u'], dept: ['d'], club: ['c'] }, { year: ['1'], event: [E1] })).toEqual([
      ['definition', DEFINITION_ERROR_KEYS.tooMany],
    ]);
  });

  it('düzenleme yalnız değişeni gönderir (tanım aynıysa yeniden sayım yok)', () => {
    const current = { name: 'Ad', definition: { club: ['c'], event: [E1, E2], year: [2] } };
    const values = (definition: object, name = 'Ad') => ({
      name,
      definition: { year: ['2'], event: [E2, E1], event_attended: false, ...definition },
    });
    expect(segmentPatch(current, values({}))).toEqual({});
    expect(segmentPatch(current, values({}, 'Yeni ad'))).toEqual({ name: 'Yeni ad' });
    expect(segmentPatch(current, values({ event_attended: true }))).toEqual({
      definition: { club: ['c'], year: [2], event: [E2, E1], event_attended: true },
    });
    expect(segmentPatch(current, values({ event: [E1] }))).toEqual({
      definition: { club: ['c'], year: [2], event: [E1] },
    });
  });

  it('arama penceresi: bugünden 365 gün önceki Istanbul günü', () => {
    expect(targetingStartsFrom(new Date('2026-11-01T10:00:00Z'))).toBe('2025-11-01');
    // UTC 22:30 = Istanbul ertesi gün 01:30.
    expect(targetingStartsFrom(new Date('2026-10-31T22:30:00Z'))).toBe('2025-11-01');
  });
});
