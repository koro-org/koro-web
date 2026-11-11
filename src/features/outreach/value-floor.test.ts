import { describe, expect, it } from 'vitest';

import { ApiError } from '@/lib/api/http';

import { flaggedValue, formLocation, VALUE_TOO_SMALL, withFormLocations } from './value-floor';

const floor = (location: string, code = VALUE_TOO_SMALL) =>
  new ApiError(422, {
    type: `urn:koro:problem:${code}`,
    code,
    status: 422,
    errors: [{ location, message: 'too small' }],
  });

describe('kitle değeri alt sınırı (BE-203)', () => {
  const sent = {
    dept: ['d1', 'd2', 'd3'],
    year: [1, 3],
    club_category: ['technology' as const, 'career' as const],
  };

  it('konumdaki sıra gönderilen tanımdaki değere çevrilir (segment, sayım, hedefli gönderi)', () => {
    expect(flaggedValue(floor('body.definition.dept[2]'), sent)).toEqual({
      dimension: 'dept',
      value: 'd3',
    });
    expect(flaggedValue(floor('body.audience.definition.year[1]'), sent)).toEqual({
      dimension: 'year',
      value: '3',
    });
    expect(flaggedValue(floor('body.definition.club_category[0]'), sent)).toEqual({
      dimension: 'club_category',
      value: 'technology',
    });
  });

  it('kayıtlı segment, başka kod, uyuşmayan konum ya da tanımsız → işaret yok', () => {
    expect(flaggedValue(floor('body.audience.segment_id.dept[0]'), sent)).toBeUndefined();
    expect(
      flaggedValue(floor('body.definition.dept[2]', 'validation_failed'), sent),
    ).toBeUndefined();
    expect(flaggedValue(floor('body.definition.dept[9]'), sent)).toBeUndefined();
    expect(flaggedValue(floor('body.definition.uni[0]'), sent)).toBeUndefined();
    expect(flaggedValue(floor('body.definition.dept[0]'), undefined)).toBeUndefined();
    expect(flaggedValue(new Error('x'), sent)).toBeUndefined();
  });

  it('hedefli gönderinin kitle konumu formun alanına', () => {
    expect(formLocation('body.audience.definition.dept[2]')).toBe('body.definition.dept[2]');
    expect(formLocation('body.audience.definition')).toBe('body.definition');
    expect(formLocation('body.audience.segment_id.dept[1]')).toBe('body.segment_id');
    expect(formLocation('body.audience.segment_id')).toBe('body.segment_id');
    expect(formLocation('body.title')).toBe('body.title');
    expect(formLocation(undefined)).toBeUndefined();

    const original = floor('body.audience.definition.club_category[1]');
    const mapped = withFormLocations(original) as ApiError;
    expect(mapped).toBeInstanceOf(ApiError);
    expect(mapped.code).toBe(VALUE_TOO_SMALL);
    expect(mapped.problem?.errors?.[0]?.location).toBe('body.definition.club_category[1]');
    const untouched = floor('body.title');
    expect(withFormLocations(untouched)).toBe(untouched);
  });
});
