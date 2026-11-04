import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import {
  CLUB_ID,
  CLUB_SLUG,
  COMPANY_ID,
  CONTACT_REQUEST_ID,
  CONVERSATION_ID,
  CONVERSATION_SUBJECT,
  EVENT_ID,
  EVENT_SLUG,
  MESSAGE_REPORT_ID,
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
    // İletişim talepleri (BE-162b): kabul edilmiş talepte Go'nun conversation_id'siyle "Konuşmaya git".
    '/mesajlar',
    `/mesajlar/${CONTACT_REQUEST_ID}`,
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

  test('iletişim talebi (WEB-056): kabul edilmiş talepten konuşmaya doğrudan bağlantı', async ({
    page,
  }) => {
    await audit(page, '/mesajlar');
    const main = page.getByRole('main');
    await expect(
      main.getByRole('link', { name: tr.messages.openConversation }).first(),
    ).toHaveAttribute('href', `/mesajlar/konusmalar/${CONVERSATION_ID}`);
    await audit(page, `/mesajlar/${CONTACT_REQUEST_ID}`);
    await expect(main.getByRole('link', { name: tr.messages.openConversation })).toHaveAttribute(
      'href',
      `/mesajlar/konusmalar/${CONVERSATION_ID}`,
    );
  });

  test('konuşmalar (WEB-056): şirket listesinde öğrenci adı ve konu, iki ekranda konu', async ({
    page,
  }) => {
    await audit(page, `/sirket/${COMPANY_ID}/konusmalar`);
    const main = page.getByRole('main');
    await expect(main.getByRole('link', { name: 'Deniz Yılmaz' })).toBeVisible();
    await expect(main.getByText(CONVERSATION_SUBJECT)).toBeVisible();
    await audit(page, `/sirket/${COMPANY_ID}/konusmalar/${CONVERSATION_ID}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Deniz Yılmaz' })).toBeVisible();
    await audit(page, '/mesajlar/konusmalar');
    await expect(main.getByText(CONVERSATION_SUBJECT)).toBeVisible();
  });

  test('mesaj şikâyeti (WEB-056): yalnız karşı tarafın mesajında, bilgi metniyle', async ({
    page,
  }) => {
    const R = tr.feed.report;
    const path = `/mesajlar/konusmalar/${CONVERSATION_ID}`;
    const reports: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().endsWith('/report')) {
        reports.push(new URL(request.url()).pathname);
      }
    });
    await audit(page, path);
    const messages = page.getByRole('region', {
      name: tr.conversations.detail.messagesTitle,
      exact: true,
    });
    const own = messages.getByRole('listitem').filter({ hasText: 'ilanınızla ilgileniyorum' });
    await expect(own.getByRole('button', { name: R.openMessage })).toHaveCount(0);
    const theirs = messages.getByRole('listitem').filter({ hasText: 'Salı 14.00' });
    await theirs.getByRole('button', { name: R.openMessage }).click();
    await expect(theirs.getByText(R.anonymityMessage)).toBeVisible();
    await expectPageChecks(page, `${path} (şikâyet formu açık)`);
    await theirs.getByLabel(R.reasons.harassment).check();
    await theirs.getByRole('button', { name: R.submit }).click();
    await expect(theirs.getByRole('status')).toHaveText(R.created);
    expect(reports).toEqual([
      `/api/v1/me/conversations/${CONVERSATION_ID}/messages/0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7d03/report`,
    ]);
  });

  test('gerçek zamanlı sinyal (WEB-056): aynı origin, belirteçsiz; sinyal konuşmayı REST’ten okutur', async ({
    page,
  }) => {
    const urls: string[] = [];
    await page.routeWebSocket('**/api/v1/me/conversations/live', (ws) => {
      urls.push(ws.url());
      setTimeout(() => {
        ws.send(
          JSON.stringify({
            type: 'message',
            conversation_id: CONVERSATION_ID,
            at: '2026-11-02T10:05:00Z',
          }),
        );
      }, 1_000);
    });
    const refreshed = page.waitForRequest(
      (request) =>
        request.method() === 'GET' &&
        new URL(request.url()).pathname === `/api/v1/me/conversations/${CONVERSATION_ID}`,
    );
    await page.goto(`/mesajlar/konusmalar/${CONVERSATION_ID}`);
    await refreshed;
    expect(urls).toHaveLength(1);
    const url = new URL(urls[0]!);
    expect(url.protocol).toBe('ws:');
    expect(url.host).toBe(new URL(page.url()).host);
    expect(url.search).toBe('');
  });

  test('moderasyon (WEB-056): mesaj şikâyetinde mesajlar gerekçeyle bir kez', async ({ page }) => {
    const M = tr.admin.moderation.reportedMessages;
    const path = `/admin/moderasyon/sikayetler/${MESSAGE_REPORT_ID}`;
    const reasons: (string | undefined)[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.endsWith(`/reports/${MESSAGE_REPORT_ID}/messages`)) {
        reasons.push(request.headers()['x-koro-access-reason']);
      }
    });
    await audit(page, path);
    const section = page.getByRole('region', { name: M.title });
    await section.getByLabel(tr.admin.breakGlass.reason).fill('Şikâyet incelemesi için gerekli');
    await section.getByRole('button', { name: M.submit }).click();
    await expect(section.getByText(M.reported, { exact: true })).toBeVisible();
    await expect(section.getByRole('button', { name: M.submit })).toHaveCount(0);
    expect(reasons).toEqual([`UTF-8''${encodeURIComponent('Şikâyet incelemesi için gerekli')}`]);
    expect(page.url()).not.toContain('gerekli');
    await expectPageChecks(page, `${path} (mesajlar açık)`);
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

  test('şirket başvurusu (WEB-054): vergi kimliği zorunlu, Go 422 alanda, TCKN yalnız tek başına gider', async ({
    page,
  }) => {
    const C = tr.company;
    const bodies: Record<string, unknown>[] = [];
    // Go'nun BE-165 yanıtı: ilk deneme 422 `orgs.tax_id_required` (alan hataları), ikincisi kayıt.
    await page.route('**/api/v1/companies', async (route) => {
      bodies.push(route.request().postDataJSON() as Record<string, unknown>);
      if (bodies.length === 1) {
        return route.fulfill({
          status: 422,
          contentType: 'application/problem+json',
          body: JSON.stringify({
            type: 'urn:koro:problem:orgs.tax_id_required',
            title: 'A tax number (VKN) or a TCKN and the tax office are required',
            status: 422,
            code: 'orgs.tax_id_required',
            errors: [
              { location: 'body.tax_no', message: 'required', code: 'orgs.tax_id_required' },
              { location: 'body.tax_office', message: 'required', code: 'orgs.tax_id_required' },
            ],
          }),
        });
      }
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        headers: { ETag: '"c1"' },
        body: JSON.stringify({
          org_id: COMPANY_ID,
          kind: 'company',
          name: 'Örnek Yazılım',
          slug: 'ornek-yazilim',
          status: 'pending_review',
          verified: false,
        }),
      });
    });
    await audit(page, '/sirket/yeni');
    await expect(page.getByText(C.create.legalNote)).toBeVisible();
    await page.getByLabel(C.create.name).fill('Örnek Yazılım');
    await page.getByLabel(C.details.sector).fill('yazilim');
    await page.getByLabel(C.details.size).selectOption('11-50');
    await page.getByLabel(C.taxId.taxNo, { exact: true }).fill('1234567890');
    await page.getByLabel(C.taxId.taxOffice, { exact: true }).fill('Kadıköy');
    await page.getByRole('button', { name: C.create.submit }).click();
    await expect(page.getByLabel(C.taxId.taxNo, { exact: true })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await expect(page.getByLabel(C.taxId.taxOffice, { exact: true })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await expect(page.getByText(tr.errors.orgs.tax_id_required).first()).toBeVisible();
    await expectPageChecks(page, '/sirket/yeni (422 alan hataları)');

    await page.getByLabel(C.taxId.kinds.tckn, { exact: true }).check();
    await expect(page.getByText(C.taxId.tcknPrivacy, { exact: false })).toBeVisible();
    await page.getByLabel(C.taxId.tckn, { exact: true }).fill('10000000146');
    await page.getByRole('button', { name: C.create.submit }).click();
    await expect(page.getByRole('heading', { name: C.create.done.title })).toBeVisible();
    expect(bodies[0]).toMatchObject({ tax_no: '1234567890', tax_office: 'Kadıköy' });
    expect(bodies[1]).toMatchObject({ tckn: '10000000146', tax_office: 'Kadıköy' });
    expect(bodies[1]).not.toHaveProperty('tax_no');
    expect(bodies[1]).not.toHaveProperty('tax_id_kind');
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
