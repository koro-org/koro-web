import { describe, expect, it } from 'vitest';

import { waitParts } from './cooldown';

describe('waitParts (WEB-067)', () => {
  it('saniyeyi dakika + saniyeye böler, kesirli süreyi yukarı yuvarlar', () => {
    expect(waitParts(90)).toEqual({ minutes: 1, seconds: 30 });
    expect(waitParts(45)).toEqual({ minutes: 0, seconds: 45 });
    expect(waitParts(120)).toEqual({ minutes: 2, seconds: 0 });
    expect(waitParts(0.2)).toEqual({ minutes: 0, seconds: 1 });
    expect(waitParts(-3)).toEqual({ minutes: 0, seconds: 0 });
  });
});
