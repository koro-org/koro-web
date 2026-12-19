import tr from '@/messages/tr.json' with { type: 'json' };

import { CLUB_SLUG } from './fixtures';
import { expect, test } from './test';

/**
 * WEB-151: oturum okunurken görünen yedekteki giriş bağlantıları betik açıkken etkisizdir (`SESSION_PENDING_CLASS`).
 * JS kapalı okurda akan içerik yerine konmaz, gördüğü hep yedektir: bağlantılar orada çalışmalı.
 */
test.describe('JS kapalı', () => {
  test.use({ javaScriptEnabled: false });

  test('kulüp sayfasında "Takip et" girişe götürür', async ({ page }) => {
    const path = `/kulupler/${CLUB_SLUG}`;
    await page.goto(path);
    await page
      .getByRole('main')
      .getByRole('link', { name: tr.follows.actions.follow, exact: true })
      .click();
    await expect(page).toHaveURL((url) => url.pathname === '/giris');
    expect(new URL(page.url()).searchParams.get('next')).toBe(path);
  });

  test('üst çubukta "Giriş yap" çalışır', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('banner')
      .getByRole('link', { name: tr.site.account.signIn, exact: true })
      .click();
    await expect(page).toHaveURL((url) => url.pathname === '/giris');
  });
});
