import { describe, expect, it } from 'vitest';

import {
  DOCUMENT_RENDER_MARK,
  htmlLimitedBots,
  isDocumentRequest,
  markDocumentRequest,
  stripDocumentMark,
} from './html-limited-bots';

describe('htmlLimitedBots', () => {
  it.each([
    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Googlebot/2.1) Chrome/130 Safari/537.36',
    'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
    'Mozilla/5.0 (compatible; YandexBot/3.0)',
    'Twitterbot/1.0',
  ])('%s → bekleyerek render (gerçek durum kodu)', (ua) =>
    expect(htmlLimitedBots.test(ua)).toBe(true),
  );

  it('tarayıcı akışlı kalır', () => {
    expect(
      htmlLimitedBots.test(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0) AppleWebKit/605.1.15 Version/19.0 Safari/605.1.15',
      ),
    ).toBe(false);
  });
});

describe('belge isteği işareti (WEB-185)', () => {
  const ua = 'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Version/19.0 Safari/605.1.15';

  it('tarayıcının belge gezinmesi ve başlıksız istemci (curl) belge isteğidir', () => {
    const navigation = { accept: 'text/html,application/xhtml+xml', 'sec-fetch-dest': 'document' };
    expect(isDocumentRequest('GET', new Headers(navigation))).toBe(true);
    // Service worker gezinmeyi yeniden gönderirse hedef `empty` olabilir; `Accept` belirleyicidir.
    expect(
      isDocumentRequest('GET', new Headers({ ...navigation, 'sec-fetch-dest': 'empty' })),
    ).toBe(true);
    expect(isDocumentRequest('head', new Headers({ accept: '*/*' }))).toBe(true);
    expect(isDocumentRequest('GET', new Headers())).toBe(true);
    expect(isDocumentRequest('POST', new Headers(navigation))).toBe(false);
  });

  // Next `RSC` ve `Next-Router-*` başlıklarını proxy'den önce söker: proxy'nin gerçekten gördüğü biçim sınanır.
  it.each([
    ['iki iz birden', { 'next-url': '/tr/panel', 'sec-fetch-dest': 'empty' }],
    ['yalnız Next-Url (Sec-Fetch göndermeyen tarayıcı)', { 'next-url': '/tr/panel' }],
    ['yalnız Sec-Fetch-Dest', { 'sec-fetch-dest': 'empty' }],
    ['RSC başlığı sökülmemiş', { rsc: '1' }],
  ])('istemci gezinmesi ve prefetch belge isteği değildir: %s', (_, headers) => {
    expect(isDocumentRequest('GET', new Headers({ accept: '*/*', ...headers }))).toBe(false);
  });

  it('işaretli User-Agent kabuksuz render alır, işaret Go’ya giderken sökülür', () => {
    const headers = new Headers({ 'user-agent': ua });
    markDocumentRequest(headers);
    markDocumentRequest(headers);
    const marked = headers.get('user-agent')!;
    expect(marked).toBe(`${ua} ${DOCUMENT_RENDER_MARK}`);
    expect(htmlLimitedBots.test(marked)).toBe(true);
    expect(stripDocumentMark(marked)).toBe(ua);
    expect(stripDocumentMark(ua)).toBe(ua);
  });

  it('User-Agent’sız istek yalnız işareti taşır, sökünce boş kalır', () => {
    const headers = new Headers();
    markDocumentRequest(headers);
    expect(headers.get('user-agent')).toBe(DOCUMENT_RENDER_MARK);
    expect(stripDocumentMark(DOCUMENT_RENDER_MARK)).toBe('');
  });
});
