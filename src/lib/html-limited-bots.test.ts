import { describe, expect, it } from 'vitest';

import { htmlLimitedBots } from './html-limited-bots';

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
