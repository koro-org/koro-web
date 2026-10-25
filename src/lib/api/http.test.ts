import { describe, expect, it } from 'vitest';

import { ApiError, okData } from './http';

describe('okData', () => {
  it('2xx gövdesini döner', () => {
    expect(okData({ status: 200, data: { a: 1 } })).toEqual({ a: 1 });
    expect(okData({ status: 204, data: undefined })).toBeUndefined();
  });

  it('2xx dışı ApiError fırlatır', () => {
    const run = () => okData({ status: 409, data: { code: 'conflict', status: 409 } });
    expect(run).toThrow(ApiError);
    try {
      run();
    } catch (e) {
      expect((e as ApiError).code).toBe('conflict');
    }
  });
});
