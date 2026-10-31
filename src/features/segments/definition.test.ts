import { describe, expect, it } from 'vitest';

import {
  CLASS_YEARS,
  companySegmentSchema,
  DEFINITION_ERROR_KEYS,
  definitionValues,
  dimensionCount,
  EMPTY_DEFINITION_VALUES,
  MAX_DIMENSIONS,
  segmentPatch,
  targetingStartsFrom,
  toChosenClub,
  toChosenDepartment,
  toDefinition,
} from './definition';

const empty = EMPTY_DEFINITION_VALUES;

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

  it('form → gövde: beş boyut; sınıf tamsayı ve sıralı; yalnız katılanlar yalnız etkinlikle (WEB-052)', () => {
    expect(toDefinition({ ...empty, year: ['3', '1'], event_attended: true })).toEqual({
      year: [1, 3],
    });
    expect(
      toDefinition({
        ...empty,
        uni: ['u'],
        dept: ['d'],
        club: ['c'],
        event: [E1],
        event_attended: true,
      }),
    ).toEqual({ uni: ['u'], dept: ['d'], club: ['c'], event: [E1], event_attended: true });
    expect(toDefinition({ ...empty, event: [E1] })).toEqual({ event: [E1] });
    const back = definitionValues({ year: [2], event: [E1], event_attended: true, club: ['c'] });
    expect(back).toEqual({ ...empty, year: ['2'], event: [E1], event_attended: true, club: ['c'] });
    expect(toDefinition(definitionValues({ uni: [], dept: ['d'] }))).toEqual({ dept: ['d'] });
  });

  it('hassas kulüp seçili gösterimde hedeflenemez', () => {
    expect(toChosenClub({ club_id: 'c', name: 'Destek', membership_private: true })).toEqual({
      value: 'c',
      title: 'Destek',
      targetable: false,
    });
    expect(
      toChosenClub({ club_id: 'k', name: 'Robotik', membership_private: false }).targetable,
    ).toBe(true);
  });

  it('bölüm üniversitesinin adıyla; kapanmış bölüm adını korur, işaretlenir (WEB-053, BE-166)', () => {
    const university = { university_id: 'u', org_id: 'o', name: 'Ege Üniversitesi', city: 'İzmir' };
    expect(
      toChosenDepartment({ department_id: 'd', name: 'Fizik', university, is_active: true }),
    ).toEqual({ value: 'd', title: 'Fizik', detail: 'Ege Üniversitesi', targetable: true });
    expect(
      toChosenDepartment({ department_id: 'd', name: 'Fizik', university, is_active: false })
        .closed,
    ).toBe(true);
  });

  it('en az bir, en çok dört boyut; hata tanımın kendisinde', () => {
    const issues = (definition: object) => {
      const r = companySegmentSchema().safeParse({
        name: 'Hedef kitle',
        definition: { ...empty, ...definition },
      });
      return r.success ? [] : r.error.issues.map((i) => [i.path.join('.'), i.message]);
    };
    expect(issues({})).toEqual([['definition', DEFINITION_ERROR_KEYS.none]]);
    expect(issues({ year: ['1'], event: [E1] })).toEqual([]);
    expect(issues({ uni: ['u'], dept: ['d'], club: ['c'], year: ['1'] })).toEqual([]);
    expect(issues({ uni: ['u'], dept: ['d'], club: ['c'], year: ['1'], event: [E1] })).toEqual([
      ['definition', DEFINITION_ERROR_KEYS.tooMany],
    ]);
  });

  it('düzenleme yalnız değişeni gönderir (tanım aynıysa yeniden sayım yok)', () => {
    const current = { name: 'Ad', definition: { club: ['c'], event: [E1, E2], year: [2] } };
    const values = (definition: object, name = 'Ad') => ({
      name,
      definition: { ...empty, club: ['c'], year: ['2'], event: [E2, E1], ...definition },
    });
    expect(segmentPatch(current, values({}))).toEqual({});
    expect(segmentPatch(current, values({}, 'Yeni ad'))).toEqual({ name: 'Yeni ad' });
    expect(segmentPatch(current, values({ event_attended: true }))).toEqual({
      definition: { club: ['c'], year: [2], event: [E2, E1], event_attended: true },
    });
    expect(segmentPatch(current, values({ event: [E1] }))).toEqual({
      definition: { club: ['c'], year: [2], event: [E1] },
    });
    expect(segmentPatch(current, values({ club: [] }))).toEqual({
      definition: { year: [2], event: [E2, E1] },
    });
  });

  it('arama penceresi: bugünden 365 gün önceki Istanbul günü', () => {
    expect(targetingStartsFrom(new Date('2026-11-01T10:00:00Z'))).toBe('2025-11-01');
    // UTC 22:30 = Istanbul ertesi gün 01:30.
    expect(targetingStartsFrom(new Date('2026-10-31T22:30:00Z'))).toBe('2025-11-01');
  });
});
