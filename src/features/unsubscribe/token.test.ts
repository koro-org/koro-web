import { describe, expect, it } from 'vitest';

import {
  confirmUnsubscribePathTokenRegExp,
  getUnsubscribeLinkPathTokenRegExp,
} from '@/lib/api/generated/zod/consent/consent.zod';

import { isUnsubscribeToken } from './token';

/** BE-153 opak belirteci: 32 rastgele bayt → 43 karakter dolgusuz base64url. */
const OPAQUE = 'q3J0Yv9mZ2xhZ1-_c2VjcmV0LXJhbmRvbS1ieXRlczA';
/** BE-062 imzalı belirteci (80–200 karakter; T-395'e dek kabul). */
const SIGNED =
  'AQEBkPAKexwXfS6POhI0VniavA-_AAAAAGdnfHgCazFDmVsbtS3ewS3gsw7aQ-VnBtDlPdnNlG_WmY1sK4o';

describe('isUnsubscribeToken (sözleşmenin yol deseni, BE-153)', () => {
  it('43 karakterlik opak ve 80–200 karakterlik imzalı biçim', () => {
    expect(OPAQUE).toHaveLength(43);
    expect(isUnsubscribeToken(OPAQUE)).toBe(true);
    expect(isUnsubscribeToken(SIGNED)).toBe(true);
    expect(isUnsubscribeToken('A'.repeat(80))).toBe(true);
    expect(isUnsubscribeToken('A'.repeat(200))).toBe(true);
  });

  it('başka uzunluk ve base64url dışı karakter Go’ya gitmez', () => {
    for (const bad of [
      '',
      'A'.repeat(42),
      'A'.repeat(44),
      'A'.repeat(79),
      'A'.repeat(201),
      `${OPAQUE.slice(0, 42)}/`,
      `${OPAQUE.slice(0, 42)}%`,
      `${OPAQUE.slice(0, 42)}.`,
      `${OPAQUE.slice(0, 42)}=`,
      `${OPAQUE.slice(0, 42)}+`,
      `${OPAQUE.slice(0, 42)} `,
      `${OPAQUE}\n`,
      `a/../${'x'.repeat(38)}`,
    ]) {
      expect(isUnsubscribeToken(bad)).toBe(false);
    }
  });

  it('sayfanın (GET) ve tek tık POST’unun deseni aynı', () => {
    expect(confirmUnsubscribePathTokenRegExp.source).toBe(getUnsubscribeLinkPathTokenRegExp.source);
    for (const value of [OPAQUE, SIGNED, 'A'.repeat(42)]) {
      expect(confirmUnsubscribePathTokenRegExp.test(value)).toBe(isUnsubscribeToken(value));
    }
  });
});
