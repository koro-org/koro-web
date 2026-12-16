import tr from '@/messages/tr.json' with { type: 'json' };

import { SECURITY_NOTIFICATION_TITLE } from './fixtures';
import { expect, SESSION, test } from './test';

/**
 * WEB-089: ilgi alanları (BE-204) ve güvenlik bildirimleri (BE-205). Taklitte öğrenci profilinde ilgi alanı yok,
 * önerilen kulübün gerekçesi `matches_interest`, tercih tablosunda güvenlik ve etkinlik güncellemeleri (e-posta + tarayıcı;
 * taklit dizileri 4 öğeye kırpar) ve bildirim listesinin başında `/me/security`
 * bağlantılı güvenlik bildirimi var (`fixtures.ts`). 360 px + axe rota envanterinde.
 */
test.describe('oturumlu', () => {
  test.use({ signedIn: true });

  test('panel: "İlgi alanına uygun" rozeti ve ilgi alanlarını seçme bağlantısı', async ({
    page,
  }) => {
    await page.goto('/panel');
    const forYou = page.getByRole('region', { name: tr.recommendations.title });
    const clubs = forYou.getByRole('region', { name: tr.recommendations.clubsTitle });
    await expect(clubs.getByText(tr.recommendations.reasons.matchesInterest)).toBeVisible();
    const link = forYou.getByRole('link', { name: tr.recommendations.interestsLink });
    await expect(link).toHaveAttribute('href', '/profil#ilgi-alanlari');
    await link.click();
    await expect(page).toHaveURL(/\/profil#ilgi-alanlari$/);
    await expect(page.getByRole('group', { name: tr.profile.interests.label })).toBeVisible();
  });

  test('profil: en çok 5 ilgi alanı; beşinciden sonra diğer kutular kapanır', async ({ page }) => {
    await page.goto('/profil');
    const C = tr.clubs.categories;
    const group = page.getByRole('group', { name: tr.profile.interests.label });
    await expect(group.getByText(/kimse göremez/)).toBeVisible();
    await expect(group.getByRole('checkbox')).toHaveCount(9);
    for (const name of [C.academic, C.technology, C.career, C.arts, C.sports]) {
      await group.getByRole('checkbox', { name, exact: true }).check();
    }
    await expect(group.getByRole('checkbox', { name: C.hobby, exact: true })).toBeDisabled();
    await expect(group.getByRole('checkbox', { name: C.culture, exact: true })).toBeDisabled();
    await group.getByRole('checkbox', { name: C.arts, exact: true }).uncheck();
    await expect(group.getByRole('checkbox', { name: C.hobby, exact: true })).toBeEnabled();
  });

  test('bildirim tercihleri: güvenlik satırı her kanalda kilitli', async ({ page }) => {
    await page.goto('/ayarlar/bildirimler');
    const security = page.getByRole('group', {
      name: tr.settings.notifications.categories.security,
      exact: true,
    });
    await expect(security.getByText(tr.settings.notifications.securityLocked)).toBeVisible();
    // WEB-111: kategori başına kart, kanal başına hemen etkili anahtar (`role="switch"`).
    const switches = security.getByRole('switch');
    await expect(switches).toHaveCount(2);
    for (const item of await switches.all()) {
      await expect(item).toBeDisabled();
      await expect(item).toHaveAttribute('aria-checked', 'true');
    }
    const events = page.getByRole('group', {
      name: tr.settings.notifications.categories.event_updates,
      exact: true,
    });
    await expect(events.getByRole('switch')).toHaveCount(2);
    for (const item of await events.getByRole('switch').all()) await expect(item).toBeEnabled();
  });

  test('bildirim listesi: güvenlik rozeti ve güvenlik ayarlarına bağlantı', async ({ page }) => {
    await page.goto('/bildirimler');
    // Satırın tamamı bağlantıdır (WEB-111, koro-design B19).
    const item = page
      .getByRole('main')
      .getByRole('link')
      .filter({ hasText: SECURITY_NOTIFICATION_TITLE });
    await expect(item.getByText(tr.notifications.security, { exact: true })).toBeVisible();
    await expect(item).toHaveAttribute('href', '/ayarlar/guvenlik');
  });

  test('e-posta/push bağlantısı /me/security → güvenlik ayarları', async ({ request }) => {
    const res = await request.get('/me/security', {
      maxRedirects: 0,
      headers: { cookie: SESSION },
    });
    expect(res.status()).toBe(307);
    expect(new URL(res.headers()['location']!, 'http://koro.invalid').pathname).toBe(
      '/ayarlar/guvenlik',
    );
  });
});
