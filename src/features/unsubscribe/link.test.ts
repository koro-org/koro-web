import { getPathMatch } from 'next/dist/shared/lib/router/utils/path-match';
import { describe, expect, it } from 'vitest';

import { securityHeaders } from '@/lib/security/csp';

import nextConfig from '../../../next.config';
import {
  isUnsubscribeToken,
  ONE_CLICK_HANDLER_PATH,
  oneClickRewritePath,
  UNSUBSCRIBE_HEADER_RULES,
  UNSUBSCRIBE_LOG_IGNORE,
  UNSUBSCRIBE_RESPONSE_HEADERS,
} from './link';

const TOKEN = 'AQEBkPAKexwXfS6POhI0VniavA-_AAAAAGdnfHgCazFDmVsbtS3ewS3gsw7aQ-VnBtDlPdnNlG_WmY1sK4o';

describe('isUnsubscribeToken', () => {
  it('yalnız base64url, 1–200 karakter', () => {
    expect(isUnsubscribeToken(TOKEN)).toBe(true);
    expect(isUnsubscribeToken('A'.repeat(200))).toBe(true);
    for (const bad of [
      '',
      'A'.repeat(201),
      'a/../x',
      'a%2Fb',
      'a.b',
      'a=b',
      'a b',
      'ab\n',
      'a+b',
    ]) {
      expect(isUnsubscribeToken(bad)).toBe(false);
    }
  });
});

describe('oneClickRewritePath', () => {
  it('yalnız POST /abonelikten-cik/<tek parça> → iç hedef', () => {
    expect(oneClickRewritePath('POST', `/abonelikten-cik/${TOKEN}`)).toBe(
      `${ONE_CLICK_HANDLER_PATH}/${TOKEN}`,
    );
    expect(oneClickRewritePath('post', '/abonelikten-cik/x')).toBe(`${ONE_CLICK_HANDLER_PATH}/x`);
  });

  it('GET/HEAD, dil önekli, eksik ya da çok parçalı yol yeniden yazılmaz', () => {
    for (const method of ['GET', 'HEAD', 'PUT', 'DELETE', 'OPTIONS']) {
      expect(oneClickRewritePath(method, `/abonelikten-cik/${TOKEN}`)).toBeUndefined();
    }
    for (const path of [
      '/abonelikten-cik',
      '/abonelikten-cik/',
      `/en/abonelikten-cik/${TOKEN}`,
      `/abonelikten-cik/${TOKEN}/x`,
      `/kulupler/abonelikten-cik/${TOKEN}`,
      `/api/v1/unsubscribe-links/${TOKEN}`,
    ]) {
      expect(oneClickRewritePath('POST', path)).toBeUndefined();
    }
  });
});

describe('başlıklar ve log maskesi', () => {
  it('next.config: genel güvenlik başlıklarından sonra abonelikten çıkma kuralları (Referrer-Policy ezilir)', async () => {
    const rules = await nextConfig.headers!();
    expect(rules).toEqual([
      { source: '/:path*', headers: securityHeaders },
      ...UNSUBSCRIBE_HEADER_RULES,
    ]);
    for (const rule of UNSUBSCRIBE_HEADER_RULES) {
      expect(rule.headers).toEqual([
        { key: 'Cache-Control', value: 'no-store' },
        { key: 'Referrer-Policy', value: 'no-referrer' },
        { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
      ]);
    }
    expect(UNSUBSCRIBE_RESPONSE_HEADERS['Referrer-Policy']).toBe('no-referrer');
  });

  it('kurallar sayfa yoluna (dil önekli/öneksiz) ve yeniden yazılmış iç hedefe uyar, başka yola uymaz', () => {
    const matchers = UNSUBSCRIBE_HEADER_RULES.map((rule) => getPathMatch(rule.source));
    const matches = (path: string) => matchers.some((match) => Boolean(match(path)));
    expect(matches(`/abonelikten-cik/${TOKEN}`)).toBe(true);
    expect(matches(`/en/abonelikten-cik/${TOKEN}`)).toBe(true);
    expect(matches(`${ONE_CLICK_HANDLER_PATH}/${TOKEN}`)).toBe(true);
    expect(matches('/abonelikten-cik')).toBe(false);
    expect(matches('/kulupler/odtu-robotik')).toBe(false);
    expect(matches('/api/revalidate')).toBe(false);
  });

  it('Next istek logu belirteçli yolları yazmaz (next.config logging)', () => {
    expect(nextConfig.logging).toEqual({ incomingRequests: { ignore: UNSUBSCRIBE_LOG_IGNORE } });
    const ignored = (url: string) => UNSUBSCRIBE_LOG_IGNORE.some((re) => re.test(url));
    for (const url of [
      `/abonelikten-cik/${TOKEN}`,
      `/en/abonelikten-cik/${TOKEN}?x=1`,
      `${ONE_CLICK_HANDLER_PATH}/${TOKEN}`,
      `/api/v1/unsubscribe-links/${TOKEN}`,
    ]) {
      expect(ignored(url)).toBe(true);
    }
    for (const url of ['/', '/kulupler/odtu-robotik', '/api/v1/me', '/ayarlar/izinler']) {
      expect(ignored(url)).toBe(false);
    }
  });
});
