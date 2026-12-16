import { describe, expect, it } from 'vitest';

import { privacyLevel } from './levels';

describe('privacyLevel', () => {
  it('etkin şirket erişimi tam profil, keşfe açık anonim profil, değilse hedefli duyuru', () => {
    expect(privacyLevel(false, true)).toBe(3);
    expect(privacyLevel(true, false)).toBe(2);
    expect(privacyLevel(false, false)).toBe(1);
  });
});
