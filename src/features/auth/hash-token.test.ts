import { describe, expect, it } from 'vitest';

import { readHashToken } from './hash-token';

describe('readHashToken', () => {
  it.each([
    ['#token=abc_DEF-123', 'abc_DEF-123'],
    ['token=abc', 'abc'],
    ['#x=1&token=abc', 'abc'],
    ['#token=', null],
    ['#', null],
    ['', null],
    ['#tok=abc', null],
  ])('%s → %s', (hash, token) => expect(readHashToken(hash)).toBe(token));

  it('belirteci değiştirmeden taşır (base64url/base32)', () => {
    const raw = 'Zm9vYmFyYmF6cXV4LWJhcl9iYXo';
    expect(readHashToken(`#token=${raw}`)).toBe(raw);
  });
});
