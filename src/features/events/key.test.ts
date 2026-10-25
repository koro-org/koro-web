import { describe, expect, it } from 'vitest';

import { eventKey, parseEventKey } from './key';

const ID = '0192f0a4-7b1c-7d2e-8f3a-123456789abc';

describe('etkinlik URL anahtarı', () => {
  it('kimlik + slug', () => {
    expect(eventKey(ID, 'go-atolyesi')).toBe(`${ID}-go-atolyesi`);
    expect(parseEventKey(`${ID}-go-atolyesi`)).toEqual({ eventId: ID, slug: 'go-atolyesi' });
  });

  it('yalnız kimlik (slug sonradan yönlendirilir)', () => {
    expect(parseEventKey(ID)).toEqual({ eventId: ID });
    expect(parseEventKey(ID.toUpperCase())).toEqual({ eventId: ID });
  });

  it.each([
    'go-atolyesi',
    `${ID}go`,
    `${ID}-`,
    `${ID}-Go`,
    `${ID}-go--x`,
    `${ID}-${'a'.repeat(101)}`,
    `${ID.slice(0, 35)}-x`,
    '../../admin',
    '',
  ])('%s geçersiz', (v) => expect(parseEventKey(v)).toBeNull());
});
