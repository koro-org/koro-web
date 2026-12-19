// @vitest-environment jsdom
import { getPathMatch } from 'next/dist/shared/lib/router/utils/path-match';
import { beforeEach, describe, expect, it } from 'vitest';

import { REQUEST_LOG_IGNORE } from '@/lib/request-log';
import { securityHeaders } from '@/lib/security/csp';

import nextConfig from '../../../next.config';
import { authorizeHref } from './authorize';
import { PENDING_CLUB_KEY, rememberPendingClub, takePendingClub } from './pending-club';
import { instagramDeletionHash, readDeletionCode } from './deletion-address';
import { INSTAGRAM_HEADER_RULES } from './proxy-rules';
import { instagramReturnHash, parseInstagramReturn, takeInstagramReturn } from './return-address';

const CLUB = '0190a000-0000-7000-8000-0000000152c1';
const PATH = '/instagram-baglantisi';

beforeEach(() => {
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('dönüş adresi', () => {
  it('sorgu → parça → değer: kod birebir taşınır, tanınmayan parametre düşer', () => {
    const code = 'AQ/b+c=d&e#f%25';
    const hash = instagramReturnHash(new URLSearchParams({ code, state: 's-_1', utm: 'x' }));
    expect(hash).not.toContain('utm');
    expect(parseInstagramReturn(`#${hash}`)).toEqual({ kind: 'granted', code, state: 's-_1' });
    expect(instagramReturnHash(new URLSearchParams({ utm: 'x' }))).toBe('');
  });

  it('ret ve eksik dönüş', () => {
    expect(parseInstagramReturn('#error=access_denied')).toEqual({ kind: 'refused', denied: true });
    expect(parseInstagramReturn('#error=server_error&code=a&state=b')).toEqual({
      kind: 'refused',
      denied: false,
    });
    for (const hash of ['', '#', '#_', '#code=a', '#state=b']) {
      expect(parseInstagramReturn(hash), hash).toBeUndefined();
    }
  });

  it('bir kez okunur, adresten hemen silinir; yönlendiricinin geçmiş durumu korunur', () => {
    window.history.replaceState({ iz: 1 }, '', `${PATH}#code=a&state=b`);
    expect(takeInstagramReturn()).toEqual({ kind: 'granted', code: 'a', state: 'b' });
    expect(window.location.href).toMatch(new RegExp(`${PATH}$`));
    expect(window.history.state).toEqual({ iz: 1 });
    expect(takeInstagramReturn()).toBeUndefined();
  });
});

describe('veri silme onay kodu', () => {
  const CODE = '0f8fad5bd9cb469fa16570867728950e';

  it('yalnız Go’nun biçimi taşınır ve okunur; başka metin sayfaya yansımaz', () => {
    const hash = instagramDeletionHash(new URLSearchParams({ code: CODE, state: 'x' }));
    expect(hash).toBe(`code=${CODE}`);
    expect(readDeletionCode(`#${hash}`)).toBe(CODE);
    for (const bad of [
      '',
      'Hesabın çalındı, bizi ara',
      '<b>x</b>',
      CODE.toUpperCase(),
      `${CODE}0`,
      `${CODE}\n`,
      'a'.repeat(32),
    ]) {
      expect(instagramDeletionHash(new URLSearchParams({ code: bad })), bad).toBe('');
      expect(readDeletionCode(`#code=${encodeURIComponent(bad)}`), bad).toBeUndefined();
    }
  });
});

describe('next.config', () => {
  it.each([PATH, '/instagram-veri-silme'])(
    '%s (dil önekli/öneksiz): no-store, no-referrer, noindex; geliştirme logunda yok',
    async (path) => {
      const rules = await nextConfig.headers!();
      const rule = INSTAGRAM_HEADER_RULES.find(({ source }) => source.endsWith(path))!;
      // Aynı başlığın son kuralı geçerli: genel Referrer-Policy'yi ezer.
      const at = (source: string) => rules.findIndex((r) => r.source === source);
      expect(rules).toContainEqual(rule);
      expect(at(rule.source)).toBeGreaterThan(at('/:path*'));
      expect(securityHeaders.some(({ key }) => key === 'Referrer-Policy')).toBe(true);
      expect(rule.headers).toEqual([
        { key: 'Cache-Control', value: 'no-store' },
        { key: 'Referrer-Policy', value: 'no-referrer' },
        { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
      ]);
      const match = getPathMatch(rule.source);
      expect(match(path)).toBeTruthy();
      expect(match(`/en${path}`)).toBeTruthy();
      expect(match('/kulupler/x')).toBeFalsy();
      for (const query of ['?code=a&state=b', '?state=b', '?error=access_denied']) {
        expect(
          REQUEST_LOG_IGNORE.some((re) => re.test(`/en${path}${query}`)),
          query,
        ).toBe(true);
      }
    },
  );
});

describe('onaya giden kulüp', () => {
  it('yalnız kulüp kimliği yazılır, bir kez okunur; UUID olmayan kayıt sayılmaz', () => {
    rememberPendingClub(CLUB);
    expect({ ...window.sessionStorage }).toEqual({ [PENDING_CLUB_KEY]: CLUB });
    expect(takePendingClub()).toBe(CLUB);
    expect(window.sessionStorage.length).toBe(0);
    expect(takePendingClub()).toBeUndefined();
    window.sessionStorage.setItem(PENDING_CLUB_KEY, '../me');
    expect(takePendingClub()).toBeUndefined();
  });
});

describe('onay adresi', () => {
  it('yalnız https ya da aynı origin', () => {
    expect(authorizeHref('https://www.instagram.com/oauth/authorize?state=b')).toBe(
      'https://www.instagram.com/oauth/authorize?state=b',
    );
    expect(authorizeHref(`${window.location.origin}${PATH}?code=a`)).toContain(PATH);
    for (const bad of ['javascript:alert(1)', 'http://ornek.test/', 'data:text/html,x', '/x', '']) {
      expect(() => authorizeHref(bad), bad).toThrow();
    }
  });
});
