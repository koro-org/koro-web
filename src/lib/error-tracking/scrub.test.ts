import { describe, expect, it } from 'vitest';

import { type ErrorEvent, scrubEvent, scrubPath, scrubText } from './scrub';

// Sentetik kişisel veri ve belirteçler (KVKK testi).
const EMAIL = 'ayse.yilmaz@ogrenci.edu.tr';
const TOKEN = 'u1N5ubT0kenAbCdEfGhIjKlMnOpQrStUvWxYz012345'; // 43 karakter, BE-153 biçimi
const SESSION = 'opaqueSessionValue123';

describe('scrubText', () => {
  it.each([
    [`fetch failed for ${EMAIL}`, EMAIL],
    ['Authorization: Bearer abc.def.ghi', 'abc.def.ghi'],
    [`cookie __Host-koro_session=${SESSION}; x=1`, SESSION],
    ['POST /api/v1/x?token=s3cr3t&page=2', 's3cr3t'],
    ['GET https://koro.example/arama?q=Ayse+Yilmaz', 'Ayse+Yilmaz'],
    [`/abonelikten-cik/${TOKEN}`, TOKEN],
    [`/api/one-click-unsubscribe/${TOKEN}`, TOKEN],
    ['{"password":"hunter2hunter2"}', 'hunter2hunter2'],
    ['IBAN TR33 0006 1005 1978 6457 8413 26', '8413 26'],
    ['TCKN 10000000146', '10000000146'],
    ['tel 0532 123 45 67', '123 45 67'],
    ['oturum 01920000-0000-7000-8000-000000000001', '01920000-0000-7000-8000-000000000001'],
  ])('%s', (input, leak) => {
    expect(scrubText(input)).not.toContain(leak);
  });

  it('zararsız metni bozmaz', () => {
    expect(scrubText('Cannot read properties of undefined (reading "id")')).toBe(
      'Cannot read properties of undefined (reading "id")',
    );
  });

  it('yol: sorgu ve parça atılır, belirteç kesimi şablonlaşır', () => {
    expect(scrubPath(`/tr/abonelikten-cik/${TOKEN}?utm=x#a`)).toBe('/tr/abonelikten-cik/[token]');
    expect(scrubPath('/[locale]/(email)/abonelikten-cik/[token]')).toBe(
      '/[locale]/(email)/abonelikten-cik/[token]',
    );
  });
});

describe('scrubEvent (beforeSend)', () => {
  const event = (): ErrorEvent => ({
    event_id: 'e1',
    timestamp: 1,
    platform: 'node',
    level: 'error',
    message: `failed for ${EMAIL}`,
    transaction: `/tr/abonelikten-cik/${TOKEN}?x=1`,
    request: {
      url: `https://koro.example/abonelikten-cik/${TOKEN}`,
      query_string: 'token=x',
      cookies: `koro_session=${SESSION}`,
      headers: { Authorization: 'Bearer zzz', 'User-Agent': 'UA' },
      data: '{"password":"p"}',
    },
    user: { id: 'u-1', email: EMAIL, ip_address: '203.0.113.7', username: 'ayse' },
    breadcrumbs: [{ message: `GET /abonelikten-cik/${TOKEN}` }],
    extra: { body: 'secret' },
    tags: { route: '/[locale]/x', email: EMAIL, session_token: 'tt', note: `see ${EMAIL}` },
    contexts: {
      req: { client_ip: '203.0.113.7', headers: { cookie: SESSION }, nested: { v: EMAIL }, n: 3 },
    },
    exception: {
      values: [
        {
          type: 'Error',
          value: `Bearer abcdef for ${EMAIL}`,
          stacktrace: {
            frames: [
              {
                filename: '/app/.next/server/page.js?v=1',
                function: 'f',
                lineno: 1,
                vars: { pw: 'p' },
              },
            ],
          },
        },
      ],
    },
  });

  it('istek, breadcrumb, ek alanlar ve kimlik dışı kullanıcı atılır; kalanlar maskelenir', () => {
    const out = scrubEvent(event());
    expect(out.request).toBeUndefined();
    expect(out.breadcrumbs).toBeUndefined();
    expect(out.extra).toBeUndefined();
    expect(out.user).toEqual({ id: 'u-1' });
    expect(out.transaction).toBe('/tr/abonelikten-cik/[token]');
    expect(out.tags).toEqual({ route: '/[locale]/x', note: 'see [email]' });
    expect(out.contexts).toEqual({ req: { nested: { v: '[email]' }, n: 3 } });
    const frame = out.exception?.values[0]?.stacktrace?.frames?.[0];
    expect(frame).toEqual({
      filename: '/app/.next/server/page.js',
      function: 'f',
      lineno: 1,
      colno: undefined,
      in_app: undefined,
    });
    const dump = JSON.stringify(out);
    for (const leak of [EMAIL, TOKEN, SESSION, 'abcdef', '203.0.113.7', 'hunter2', '"pw"']) {
      expect(dump).not.toContain(leak);
    }
  });

  it('kimliksiz kullanıcı tamamen düşer', () => {
    const out = scrubEvent({ ...event(), user: { email: EMAIL } });
    expect(out.user).toBeUndefined();
  });
});
