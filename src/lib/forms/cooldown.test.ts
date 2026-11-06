import { createTranslator } from 'next-intl';
import { describe, expect, it } from 'vitest';

import en from '@/messages/en.json';
import tr from '@/messages/tr.json';

import { formatWait, waitParts } from './cooldown';

describe('waitParts (WEB-067, WEB-075)', () => {
  it('bir saatin altında süreyi dakika ve saniyeye böler', () => {
    expect(waitParts(90)).toEqual({ hours: 0, minutes: 1, seconds: 30 });
    expect(waitParts(45)).toEqual({ hours: 0, minutes: 0, seconds: 45 });
    expect(waitParts(120)).toEqual({ hours: 0, minutes: 2, seconds: 0 });
    expect(waitParts(0.2)).toEqual({ hours: 0, minutes: 0, seconds: 1 });
    expect(waitParts(-3)).toEqual({ hours: 0, minutes: 0, seconds: 0 });
    expect(waitParts(3599)).toEqual({ hours: 0, minutes: 59, seconds: 59 });
  });

  it('bir saat ve üstünde saat ve dakikaya böler, kalan saniyeyi yukarı yuvarlar', () => {
    expect(waitParts(3600)).toEqual({ hours: 1, minutes: 0, seconds: 0 });
    expect(waitParts(3601)).toEqual({ hours: 1, minutes: 1, seconds: 0 });
    expect(waitParts(7259)).toEqual({ hours: 2, minutes: 1, seconds: 0 });
    expect(waitParts(7199)).toEqual({ hours: 2, minutes: 0, seconds: 0 });
  });
});

describe('formatWait (WEB-075)', () => {
  const cases = [
    [28799, '8 sa', '8 h'],
    [29100, '8 sa 5 dk', '8 h 5 min'],
    [3600, '1 sa', '1 h'],
    [3599, '59 dk 59 sn', '59 min 59 s'],
    [90, '1 dk 30 sn', '1 min 30 s'],
    [120, '2 dk', '2 min'],
    [45, '45 sn', '45 s'],
  ] as const;

  it.each(cases)('%d saniye: %s / %s', (total, inTurkish, inEnglish) => {
    const trText = createTranslator({ locale: 'tr', messages: tr, namespace: 'forms.wait' });
    const enText = createTranslator({ locale: 'en', messages: en, namespace: 'forms.wait' });
    expect(formatWait(total, trText)).toBe(inTurkish);
    expect(formatWait(total, enText)).toBe(inEnglish);
  });
});
