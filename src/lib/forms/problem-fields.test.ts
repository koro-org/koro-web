import { describe, expect, it } from 'vitest';

import { ApiError } from '@/lib/api/http';
import tr from '@/messages/tr.json';

import {
  fieldForLocation,
  FormMessageError,
  problemOutcome,
  withRateLimitMessage,
} from './problem-fields';

function keysOf(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' ? keysOf(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}
const keys = new Set(keysOf(tr));
const has = (key: string) => keys.has(key);
const fields = ['email', 'password', 'consents'];

describe('fieldForLocation', () => {
  const known = [...fields, 'new_password', 'answers.tshirt', 'answers'];
  it.each([
    ['body.email', 'email'],
    ['body.consents[0].text_sha256', 'consents'],
    ['body.new_password', 'new_password'],
    ['body.answers.tshirt', 'answers.tshirt'],
    ['body.answers.other', 'answers'],
    ['body.emailx', undefined],
    ['body', undefined],
    ['path.org_id', undefined],
    [undefined, undefined],
  ])('%s → %s', (location, field) => expect(fieldForLocation(location, known)).toBe(field));
});

describe('problemOutcome', () => {
  it('alan hatası olmayan sorun form düzeyine düşer (hesap var/yok ipucu yok)', () => {
    const e = new ApiError(401, { code: 'identity.invalid_credentials', status: 401 });
    expect(problemOutcome(e, fields, has)).toEqual({
      formMessageKey: 'errors.identity.invalid_credentials',
      fieldIssues: [],
    });
  });

  it('modül kodunun alan hatası o alana kodun iletisiyle yazılır', () => {
    const e = new ApiError(422, {
      code: 'identity.weak_password',
      status: 422,
      errors: [{ location: 'body.password', message: 'is too short' }],
    });
    expect(problemOutcome(e, fields, has)).toEqual({
      fieldIssues: [{ field: 'password', messageKey: 'errors.identity.weak_password' }],
    });
  });

  it.each([
    ['identity.weak_password', 'body.password', 'password'],
    ['identity.password_too_common', 'body.password', 'password'],
    ['identity.password_contains_personal_info', 'body.new_password', 'new_password'],
  ])('parola kodu %s (%s) alana kendi iletisiyle düşer (BE-237)', (code, location, field) => {
    const e = new ApiError(422, { code, status: 422, errors: [{ location, message: 'x' }] });
    expect(problemOutcome(e, [...fields, 'new_password'], has)).toEqual({
      fieldIssues: [{ field, messageKey: `errors.${code}` }],
    });
  });

  it('genel doğrulama hatasında alanlar genel iletiyi alır; Go metni kullanılmaz', () => {
    const e = new ApiError(422, {
      code: 'validation_failed',
      status: 422,
      errors: [
        { location: 'body.email', message: 'expected length <= 320' },
        { location: 'body.email', message: 'second' },
        { location: 'body.consents[1].purpose_code', message: 'x' },
      ],
    });
    expect(problemOutcome(e, fields, has)).toEqual({
      fieldIssues: [
        { field: 'email', messageKey: 'forms.errors.invalid' },
        { field: 'consents', messageKey: 'forms.errors.invalid' },
      ],
    });
  });

  it('iç içe alan (dinamik form) kendi adına bağlanır', () => {
    const e = new ApiError(422, {
      code: 'validation_failed',
      status: 422,
      errors: [{ location: 'body.answers.tshirt', message: 'x' }],
    });
    expect(problemOutcome(e, ['answers.tshirt', 'answers.motivation'], has)).toEqual({
      fieldIssues: [{ field: 'answers.tshirt', messageKey: 'forms.errors.invalid' }],
    });
  });

  it('formda olmayan alanın hatası form düzeyine de yazılır', () => {
    const e = new ApiError(422, {
      code: 'identity.privacy_notice_invalid',
      status: 422,
      errors: [{ location: 'body.privacy_notice_version_id', message: 'x' }],
    });
    expect(problemOutcome(e, fields, has)).toEqual({
      formMessageKey: 'errors.identity.privacy_notice_invalid',
      fieldIssues: [],
    });
  });

  describe('girdinin kendi kodu (BE-140)', () => {
    const lines = ['lines.0', 'lines.1', 'lines.2'];
    // Çok kalemli sepetin reddi (BE-139): problemin kodu ilk retin kodu, her girdi kendi kodunu taşır.
    const cart = (errors: { location: string; code?: string }[]) =>
      new ApiError(409, {
        code: 'catalog.sold_out',
        status: 409,
        errors: errors.map((e) => ({ ...e, message: 'refused' })),
      });

    it('iki farklı kodlu ret: her alan kendi kodunun iletisini alır', () => {
      const e = cart([
        { location: 'body.lines[0].offering_id', code: 'catalog.sold_out' },
        { location: 'body.lines[2].offering_id', code: 'catalog.per_buyer_limit' },
      ]);
      expect(problemOutcome(e, lines, has)).toEqual({
        fieldIssues: [
          { field: 'lines.0', messageKey: 'errors.catalog.sold_out' },
          { field: 'lines.2', messageKey: 'errors.catalog.per_buyer_limit' },
        ],
      });
    });

    it('okura özgü metin girdinin koduna da uygulanır', () => {
      const e = cart([
        { location: 'body.lines[0].offering_id', code: 'catalog.sold_out' },
        { location: 'body.lines[1].offering_id', code: 'catalog.payee_not_active' },
      ]);
      expect(problemOutcome(e, lines, has, 'buyer').fieldIssues).toEqual([
        { field: 'lines.0', messageKey: 'errors.catalog.sold_out' },
        { field: 'lines.1', messageKey: 'buyerErrors.catalog.payee_not_active' },
      ]);
    });

    it('kodsuz eski yanıt, katalogda olmayan kod: problemin koduna düşer', () => {
      const e = cart([
        { location: 'body.lines[0].offering_id' },
        { location: 'body.lines[1].offering_id', code: 'catalog.no_such_code' },
      ]);
      expect(problemOutcome(e, lines, has).fieldIssues).toEqual([
        { field: 'lines.0', messageKey: 'errors.catalog.sold_out' },
        { field: 'lines.1', messageKey: 'errors.catalog.sold_out' },
      ]);
    });

    it('platform kodlu girdi genel iletiyi alır', () => {
      const e = cart([
        { location: 'body.lines[0].offering_id', code: 'catalog.sold_out' },
        { location: 'body.lines[1].offering_id', code: 'validation_failed' },
      ]);
      expect(problemOutcome(e, lines, has).fieldIssues).toEqual([
        { field: 'lines.0', messageKey: 'errors.catalog.sold_out' },
        { field: 'lines.1', messageKey: 'forms.errors.invalid' },
      ]);
    });
  });

  it('ağ hatası, bilinmeyen hata ve FormMessageError', () => {
    expect(problemOutcome(new TypeError('fetch failed'), fields, has).formMessageKey).toBe(
      'errors.network',
    );
    expect(problemOutcome(new Error('x'), fields, has).formMessageKey).toBe('errors.generic');
    expect(problemOutcome(new FormMessageError('auth.x'), fields, has)).toEqual({
      formMessageKey: 'auth.x',
      fieldIssues: [],
    });
  });

  it('429 bekleme süresi sonuçta (WEB-067): ApiError Retry-After’ı ve FormMessageError süresi', () => {
    const limited = new ApiError(429, { code: 'rate_limited', status: 429 }, 90);
    expect(problemOutcome(limited, fields, has).retryAfter).toBe(90);
    expect(problemOutcome(new ApiError(429, null), fields, has).retryAfter).toBeUndefined();
    expect(
      problemOutcome(new FormMessageError('sms.rateLimited', { retryAfter: 30 }), fields, has),
    ).toEqual({ formMessageKey: 'sms.rateLimited', fieldIssues: [], retryAfter: 30 });
  });
});

describe('withRateLimitMessage (WEB-146)', () => {
  it('429 → ucun metni + Retry-After; öteki hatalar ve başarı olduğu gibi', async () => {
    const limited = new ApiError(429, { code: 'rate_limited', status: 429 }, 120);
    const error = await withRateLimitMessage(
      'auth.addressRateLimited',
      Promise.reject(limited),
    ).catch((e: unknown) => e);
    expect(problemOutcome(error, fields, has)).toEqual({
      formMessageKey: 'auth.addressRateLimited',
      fieldIssues: [],
      retryAfter: 120,
    });
    expect(has('auth.addressRateLimited')).toBe(true);
    expect(has('profile.edu.rateLimited')).toBe(true);
    const other = new ApiError(422, { code: 'validation_failed', status: 422 });
    await expect(withRateLimitMessage('auth.x', Promise.reject(other))).rejects.toBe(other);
    await expect(withRateLimitMessage('auth.x', Promise.resolve(7))).resolves.toBe(7);
  });
});
