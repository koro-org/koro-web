import { describe, expect, it } from 'vitest';

import { ApiError, okData, parseRetryAfter, retryAfterSeconds, toApiResponse } from './http';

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

describe('Retry-After (WEB-067, BE-178)', () => {
  it('yalnız pozitif tam sayı saniye okunur', () => {
    expect(parseRetryAfter('90')).toBe(90);
    expect(parseRetryAfter(' 1 ')).toBe(1);
    for (const bad of [null, undefined, '', '0', '-5', '1.5', 'abc', 'Wed, 21 Oct 2026 07:28:00 GMT']) {
      expect(parseRetryAfter(bad)).toBeUndefined();
    }
  });

  const problemResponse = (status: number, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify({ code: 'rate_limited', status }), {
      status,
      headers: { 'Content-Type': 'application/problem+json', ...headers },
    });

  it('429 başlığı ApiError’a iliştirilir; başlıksız 429 süre taşımaz, 503’ünki formu kilitlemez', async () => {
    const limited = await toApiResponse(problemResponse(429, { 'Retry-After': '45' })).catch(
      (e: unknown) => e,
    );
    expect(limited).toBeInstanceOf(ApiError);
    expect((limited as ApiError).retryAfter).toBe(45);
    expect(retryAfterSeconds(limited)).toBe(45);

    const bare = await toApiResponse(problemResponse(429)).catch((e: unknown) => e);
    expect(retryAfterSeconds(bare)).toBeUndefined();

    const unavailable = await toApiResponse(problemResponse(503, { 'Retry-After': '30' })).catch(
      (e: unknown) => e,
    );
    expect((unavailable as ApiError).retryAfter).toBe(30);
    expect(retryAfterSeconds(unavailable)).toBeUndefined();
    expect(retryAfterSeconds(new Error('x'))).toBeUndefined();
  });
});
