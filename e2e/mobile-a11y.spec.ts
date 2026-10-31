import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import {
  CLUB_ID,
  CLUB_SLUG,
  COMPANY_ID,
  CONVERSATION_ID,
  EVENT_ID,
  EVENT_SLUG,
  REGISTRATION_ID,
  UNIVERSITY_ID,
} from './fixtures';
import { expect, test } from './test';

/**
 * WEB-048c (Q-41, SR §14/§16-8, BA §6.3): kritik sayfalar 360×740'ta yatay kaydırmasız ve WCAG 2.2 AA'nın otomatik
 * denetlenebilen kısmında kritik/ciddi ihlalsiz. Her sayfada tek `<main id="main">` ("İçeriğe geç" hedefi) aranır.
 * Go yok: API taklidi `mock-api.ts` (sözleşmeden üretilen yanıtlar + `fixtures.ts`).
 */
const WIDTH = 360;
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const EVENT_KEY = `${EVENT_ID}-${EVENT_SLUG}`;

async function audit(page: Page, path: string) {
  const response = await page.goto(path);
  expect(response?.status(), `${path} durum kodu`).toBeLessThan(400);
  await page.waitForLoadState('networkidle');
  // Yönlendirme (ör. oturumsuz → giriş) denetimi boşa düşürmesin: istenen sayfa açık kalmalı.
  expect(new URL(page.url()).pathname, `${path} yönlendirilmemeli`).toBe(path);
  const heading = (await page.locator('h1').first().textContent())?.trim();
  expect(heading, `${path} hata/404 ekranı açılmamalı`).not.toBe(tr.pages.notFound);
  expect(heading, `${path} hata/404 ekranı açılmamalı`).not.toBe(tr.appShell.error.title);
  await expectPageChecks(page, path);
}

async function expectPageChecks(page: Page, path: string) {
  await expect(page.locator('main#main'), `${path}: tek <main id="main">`).toHaveCount(1);
  await expect(page.getByRole('link', { name: tr.common.skipToContent })).toHaveAttribute(
    'href',
    '#main',
  );
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth, `${path}: ${WIDTH} px'de yatay kaydırma`).toBeLessThanOrEqual(WIDTH);
  const { violations, passes } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  expect(passes.length, `${path}: axe kural değerlendirdi`).toBeGreaterThan(0);
  // Özet CI günlüğüne: orta/küçük ihlaller testi kırmaz ama görünür kalır (tasarım paketinde ele alınır).
  const count = (impact: string) => violations.filter((v) => v.impact === impact).length;
  console.log(
    `[axe] ${path}: kritik ${count('critical')}, ciddi ${count('serious')}, orta ${count('moderate')}, küçük ${count('minor')}` +
      (violations.length > 0 ? ` (${violations.map((v) => v.id).join(', ')})` : ''),
  );
  const blocking = violations
    .filter((v) => v.impact === 'critical' || v.impact === 'serious')
    .map((v) => ({
      rule: v.id,
      impact: v.impact,
      help: v.help,
      targets: v.nodes.slice(0, 5).map((n) => n.target.join(' ')),
    }));
  expect(blocking, `${path}: axe kritik/ciddi ihlal`).toEqual([]);
}

test.describe('oturumsuz', () => {
  for (const path of [
    '/kulupler',
    '/etkinlikler',
    '/giris',
    '/kayit',
    `/etkinlikler/${EVENT_KEY}`,
    `/kulupler/${CLUB_SLUG}`,
  ]) {
    test(path, async ({ page }) => audit(page, path));
  }
});

test('/ (ana sayfa): tanım, kimler için, etkinlik ve kulüp kartları', async ({ page }) => {
  await audit(page, '/');
  await expect(page.getByRole('heading', { level: 1, name: tr.home.title })).toBeVisible();
  for (const name of [tr.home.audiences.title, tr.home.events.title, tr.home.clubs.title]) {
    await expect(page.getByRole('heading', { level: 2, name, exact: true })).toBeVisible();
  }
  const events = page.getByRole('region', { name: tr.home.events.title });
  await expect(events.getByRole('link', { name: 'Bahar Kariyer Günü' })).toHaveAttribute(
    'href',
    `/etkinlikler/${EVENT_KEY}`,
  );
  await expect(page.getByRole('link', { name: 'Robotik Kulübü' }).first()).toHaveAttribute(
    'href',
    `/kulupler/${CLUB_SLUG}`,
  );
});

test.describe('oturumlu', () => {
  test.use({ signedIn: true });

  for (const path of [
    '/duyurular',
    '/etkinliklerim',
    `/etkinliklerim/kayit/${REGISTRATION_ID}/bilet`,
    '/kulup',
    `/kulup/${CLUB_ID}`,
    `/kulup/${CLUB_ID}/segmentler`,
    '/sirket',
    `/sirket/${COMPANY_ID}`,
    `/sirket/${COMPANY_ID}/kesif`,
    // Şirketin kitle ve duyuruları (WEB-046, WEB-052): segment tanımı seçicileri, hedefli gönderi + haklar.
    `/sirket/${COMPANY_ID}/segmentler`,
    `/sirket/${COMPANY_ID}/duyurular`,
    `/sirket/${COMPANY_ID}/duyurular/hedefli`,
    `/sirket/${COMPANY_ID}/dagitimlar`,
    // Konuşmalar (WEB-047): liste + konuşma ekranı, öğrenci ve şirket.
    '/mesajlar/konusmalar',
    `/sirket/${COMPANY_ID}/konusmalar`,
    `/sirket/${COMPANY_ID}/konusmalar/${CONVERSATION_ID}`,
    '/universite',
    // Panel ana sayfaları istatistikleriyle (WEB-049: BE-163 + BE-164 KPI, tarih aralığı seçici).
    `/universite/${UNIVERSITY_ID}`,
    '/admin',
  ]) {
    test(path, async ({ page }) => audit(page, path));
  }

  test('etkinlik ayrıntısı + kayıt formu', async ({ page }) => {
    const path = `/etkinlikler/${EVENT_KEY}`;
    await audit(page, path);
    const start = page.getByRole('button', { name: tr.registration.start, exact: true });
    // Taklitte okurun bu etkinlikte kaydı varsa düğme yerine durum görünür; ikisi de denetlenir.
    if ((await start.count()) > 0) {
      await start.click();
      await page.waitForLoadState('networkidle');
      await expectPageChecks(page, `${path} (kayıt formu açık)`);
    }
  });

  test('konuşma ekranı (WEB-047): mesajlar düz metin, yön karakteri etkisiz, yazma kutusu', async ({
    page,
  }) => {
    const path = `/mesajlar/konusmalar/${CONVERSATION_ID}`;
    await audit(page, path);
    await expect(page.getByText('Eski kayıt: fatura\ufffdtxt.exe')).toBeVisible();
    await expect(
      page.getByRole('textbox', { name: tr.conversations.composer.label }),
    ).toBeVisible();
    await expect(page.getByRole('note')).toHaveText(tr.conversations.detail.contactNotice);
  });

  test('panel istatistikleri (WEB-049): kutucuklar, tahminler, aralık seçici', async ({ page }) => {
    const S = tr.stats;
    await audit(page, '/admin');
    await expect(page.getByRole('region', { name: S.metrics.title })).toBeVisible();
    await expect(page.getByText(S.metrics.names.engaged_verified_students)).toBeVisible();
    await expect(page.getByText(S.metrics.suppressed)).toBeVisible();
    await expect(page.getByRole('form', { name: S.range.label })).toBeVisible();
    await page.getByLabel(S.range.from).fill('2026-10-01');
    await page.getByRole('button', { name: S.range.apply }).click();
    await page.waitForURL(/baslangic=2026-10-01/);
    await expectPageChecks(page, '/admin (aralık seçili)');

    await audit(page, `/kulup/${CLUB_ID}`);
    await expect(page.getByRole('region', { name: S.club.members.title })).toBeVisible();
    await expect(page.getByText(S.club.events.notHeld)).toBeVisible();

    await audit(page, `/sirket/${COMPANY_ID}`);
    const audience = page.getByRole('region', { name: S.company.audience.title });
    await expect(audience.getByText('250+')).toBeVisible();
    await expect(audience.getByText('< 10')).toBeVisible();

    await audit(page, `/universite/${UNIVERSITY_ID}`);
    await expect(page.getByRole('region', { name: S.university.students.title })).toBeVisible();
    await expect(page.getByText(S.university.students.smallGroups)).toBeVisible();
  });

  test('mobil menü açıkken', async ({ page }) => {
    await audit(page, '/duyurular');
    const menu = page.getByRole('button', { name: tr.shell.menu, exact: true });
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await expectPageChecks(page, '/duyurular (menü açık)');
    await page.keyboard.press('Escape');
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(menu).toBeFocused();
  });
});
