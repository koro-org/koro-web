import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import { CLUB_ID, COMPANY_ID, UNIVERSITY_ID } from './fixtures';
import { MOCK_API_PORT } from './global-setup';
import {
  ACCEPTED_SUBJECT,
  INQUIRIES_RESET_PATH,
  INQUIRIES_SESSION_VALUE,
  RECEIVED_SUBJECT,
  SENDER_COMPANY,
} from './inquiries';
import { expect, loadedMain, test } from './test';

/**
 * Kurumlar arası iş birliği talepleri (WEB-189): şirket takvimden kulübe yazar, kulüp Talepler'den yanıtlar, iki kurum
 * yazışır. Yazışma varsayılan kapalıdır: kapalıyken hiçbir giriş noktası yok, adresler bulunamadı verir. Taklit
 * durumludur (`e2e/inquiries.ts`); her test başlangıç hâlinden başlar.
 */
const COMPANY = `/sirket/${COMPANY_ID}`;
const CLUB = `/kulup/${CLUB_ID}`;
const UNIVERSITY = `/universite/${UNIVERSITY_ID}`;
const T = tr.clubInquiries;
const NAV = tr.org.nav;
const EVENT = 'Bahar Kariyer Günü';
const SEED = 'Yapay Zekâ Paneli';

test.use({ signedIn: true, viewport: { width: 1440, height: 900 } });

test.beforeEach(async () => {
  await fetch(`http://127.0.0.1:${MOCK_API_PORT}${INQUIRIES_RESET_PATH}`, { method: 'POST' });
});

async function expectNoAxeViolations(page: Page, label: string) {
  await page.evaluate(async () => {
    const ending = document
      .getAnimations()
      .filter((a) => Number.isFinite(Number(a.effect?.getComputedTiming().endTime)));
    await Promise.all(ending.map((a) => a.finished.catch(() => undefined)));
  });
  // Kabuğun kurum seçicisi geniş ekranda `label-content-name-mismatch` veriyor (WEB-186 bulgusu, kapsam dışı).
  const { violations } = await new AxeBuilder({ page })
    .exclude('[data-slot="popover-trigger"].min-h-10')
    .options({
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    })
    .analyze();
  const blocking = violations
    .filter((v) => ['critical', 'serious', 'moderate'].includes(v.impact ?? ''))
    .map((v) => ({ rule: v.id, targets: v.nodes.slice(0, 5).map((n) => n.target.join(' ')) }));
  expect(blocking, `${label}: axe kritik/ciddi/orta ihlal`).toEqual([]);
}

/** Açık ve gece temasında, geniş ve dar ekranda axe + yatay kaydırma. */
async function auditEverywhere(page: Page, label: string) {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    for (const width of [1440, 1024, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const at = `${label} (${width} px, ${colorScheme})`;
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        at,
      ).toBeLessThanOrEqual(width);
      await expectNoAxeViolations(page, at);
    }
  }
  await page.emulateMedia({ colorScheme: 'light' });
  await page.setViewportSize({ width: 1440, height: 900 });
}

test('kapalıyken giriş noktası yok, adresler bulunamadı verir', async ({ page }) => {
  // Takvim paneli: düzenleyen bölümü eskisi gibi, "Kulübe yaz" yok.
  await page.goto(`${COMPANY}/etkinlikler?gorunum=liste`);
  let main = await loadedMain(page);
  await main.getByRole('link', { name: EVENT }).click();
  const panel = page.getByRole('dialog', { name: EVENT });
  await expect(panel.getByRole('link', { name: /Robotik Kulübü/ })).toBeVisible();
  await expect(panel.getByRole('button', { name: T.write.action.club })).toHaveCount(0);

  // İzleme kaydı: yazışma kartı yok.
  await page.goto(`${COMPANY}/etkinlikler/takip/${COMPANY_ID}`);
  main = await loadedMain(page);
  await expect(main.getByRole('heading', { level: 1, name: SEED })).toBeVisible();
  await expect(
    main.getByRole('heading', { name: tr.company.pipeline.inquiry.title.club }),
  ).toHaveCount(0);

  // Mesajlar: sekme şeridi yok; kulüp ve üniversitede "Talepler" yok.
  await page.goto(`${COMPANY}/konusmalar`);
  main = await loadedMain(page);
  await expect(main.getByRole('navigation', { name: NAV.items.messages, exact: true })).toHaveCount(
    0,
  );
  for (const home of [CLUB, UNIVERSITY]) {
    await page.goto(home);
    await loadedMain(page);
    const menu = page.getByRole('navigation', { name: tr.panel.nav, exact: true });
    await expect(menu.getByRole('link', { name: NAV.items.home, exact: true })).toBeVisible();
    await expect(menu.getByRole('link', { name: NAV.items.inquiries, exact: true })).toHaveCount(0);
  }

  for (const path of [
    `${COMPANY}/konusmalar/kulupler`,
    `${COMPANY}/konusmalar/kulupler/${COMPANY_ID}`,
    `${CLUB}/talepler`,
    `${CLUB}/talepler/${CLUB_ID}`,
    `${UNIVERSITY}/talepler`,
    `${UNIVERSITY}/talepler/${UNIVERSITY_ID}`,
  ]) {
    await page.goto(path);
    main = await loadedMain(page);
    await expect(main.getByRole('heading', { level: 1 }), path).toHaveText(
      tr.errorPages.notFound.title,
    );
  }
});

test.describe('açıkken', () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({
      cookie: `__Host-koro_session=${INQUIRIES_SESSION_VALUE}`,
    });
  });

  test('şirket yazar → kulüp kabul eder → iki kurum yazışır (klavyeyle)', async ({ page }) => {
    const SUBJECT = 'Kariyer gününüze sponsor olmak istiyoruz';

    // 1. Takvim paneli: "Kulübe yaz", sınırlar ve gizlilik göndermeden önce görünür.
    await page.goto(`${COMPANY}/etkinlikler?gorunum=liste`);
    let main = await loadedMain(page);
    await main.getByRole('link', { name: EVENT }).click();
    const panel = page.getByRole('dialog', { name: EVENT });
    const write = panel.getByRole('button', { name: T.write.action.club });
    await write.focus();
    await page.keyboard.press('Enter');
    const topic = panel.getByRole('combobox', { name: T.form.topic });
    await expect(topic).toBeFocused();
    for (const limit of [T.form.limits.messages, T.form.limits.event, T.form.limits.daily]) {
      await expect(panel.getByText(limit)).toBeVisible();
    }
    await expect(panel.getByText(T.composer.privacy.company)).toBeVisible();
    await auditEverywhere(page, 'talep formu');

    // Vazgeçince odak düğmeye döner.
    await panel.getByRole('button', { name: T.form.cancel }).click();
    await expect(write).toBeFocused();
    await write.click();
    await topic.selectOption('sponsorship');
    await panel.getByRole('textbox', { name: T.form.subject, exact: true }).fill(SUBJECT);
    await panel
      .getByRole('textbox', { name: T.form.message, exact: true })
      .fill('Merhaba, etkinliğinizin ana sponsoru olmak istiyoruz.');
    await panel.getByRole('button', { name: T.form.submit }).click();
    await expect(panel.getByText(T.write.sent)).toBeVisible();
    await expect(panel.getByText(T.statuses.company.sent, { exact: true })).toBeVisible();
    const openInquiry = panel.getByRole('link', { name: T.write.open });
    await expect(openInquiry).toBeFocused();
    await expect(write).toHaveCount(0);

    // 2. Mesajlar › Kulüpler: talep ve kalan mesaj hakkı.
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 2, name: SUBJECT })).toBeVisible();
    main = page.getByRole('main');
    const inquiryUrl = new URL(page.url()).pathname;
    await expect(
      main.getByRole('link', { name: NAV.tabs.clubInquiries, exact: true }),
    ).toHaveAttribute('aria-current', 'page');
    await expect(main.getByText('Kalan: 2.')).toBeVisible();
    await expect(main.getByRole('button', { name: T.thread.withdraw })).toBeVisible();

    // 3. Kulüp: Talepler → talep → "İlgileniyoruz".
    await page.goto(`${CLUB}/talepler`);
    main = await loadedMain(page);
    await expect(
      page
        .getByRole('navigation', { name: tr.panel.nav, exact: true })
        .getByRole('link', { name: NAV.items.inquiries, exact: true }),
    ).toHaveAttribute('aria-current', 'page');
    await expect(main.getByText(RECEIVED_SUBJECT)).toBeVisible();
    await main.getByRole('link', { name: new RegExp(SUBJECT) }).click();
    await expect(page.getByRole('heading', { level: 2, name: SUBJECT })).toBeVisible();
    main = page.getByRole('main');
    await main.getByLabel(T.answer.message).fill('Memnun oluruz, bütçeyi konuşalım.');
    await main.getByRole('button', { name: T.answer.accept }).focus();
    await page.keyboard.press('Enter');
    // Kabulden sonra odak yazma alanında, sonucu canlı bölge söyler.
    const composer = main.getByRole('textbox', { name: tr.conversations.composer.labelCompany });
    await expect(composer).toBeFocused();
    await expect(main.getByRole('status').filter({ hasText: T.notes.host.accepted })).toBeVisible();
    await expect(main.getByText('Memnun oluruz, bütçeyi konuşalım.')).toBeVisible();
    await expect(main.getByText(T.composer.privacy.host)).toBeVisible();
    await composer.fill('Salı günü uygun musunuz?');
    await main.getByRole('button', { name: tr.conversations.composer.submit }).click();
    await expect(main.getByRole('list').getByText('Salı günü uygun musunuz?')).toBeVisible();
    await auditEverywhere(page, 'kabul edilen talep, kulüp');

    // 4. Şirket: durum ve mesajlar kulübün adıyla; kişi adı yok.
    await page.goto(inquiryUrl);
    main = await loadedMain(page);
    await expect(
      main.getByRole('status').filter({ hasText: 'ilgilendiğini bildirdi' }),
    ).toBeVisible();
    const reply = main.getByRole('listitem').filter({ hasText: 'Salı günü uygun musunuz?' });
    await expect(reply).toContainText('Robotik Kulübü');
    await expect(main.getByText('Kalan: 3.')).toBeVisible();
  });

  test('şirket geri çeker; kulüp uygun bulmaz: odak konu başlığında, yazma kutusu yok', async ({
    page,
  }) => {
    // Kulüp: "Uygun değil" onay penceresiyle.
    await page.goto(`${CLUB}/talepler/${CLUB_ID}`);
    let main = await loadedMain(page);
    await expect(main.getByText(SENDER_COMPANY).first()).toBeVisible();
    await auditEverywhere(page, 'yanıt bekleyen talep');
    await main.getByRole('button', { name: T.answer.decline }).click();
    const decline = page.getByRole('alertdialog', { name: T.answer.declineTitle });
    await expect(decline.getByRole('button', { name: T.answer.cancel })).toBeFocused();
    await decline.getByRole('button', { name: T.answer.declineConfirm }).click();
    await expect(main.getByRole('status').filter({ hasText: T.notes.host.declined })).toBeVisible();
    await expect(main.getByRole('heading', { level: 2, name: RECEIVED_SUBJECT })).toBeFocused();
    await expect(main.getByRole('textbox')).toHaveCount(0);

    // Şirket: izleme kaydından yazılmamış etkinlik yok; takvimden yazıp geri çeker.
    await page.goto(`${COMPANY}/etkinlikler?gorunum=liste`);
    main = await loadedMain(page);
    await main.getByRole('link', { name: EVENT }).click();
    const panel = page.getByRole('dialog', { name: EVENT });
    await panel.getByRole('button', { name: T.write.action.club }).click();
    await panel.getByRole('combobox', { name: T.form.topic }).selectOption('other');
    await panel.getByRole('textbox', { name: T.form.subject, exact: true }).fill('Kısa bir soru');
    await panel
      .getByRole('textbox', { name: T.form.message, exact: true })
      .fill('Etkinlik salonu kaç kişilik?');
    await panel.getByRole('button', { name: T.form.submit }).click();
    await panel.getByRole('link', { name: T.write.open }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Kısa bir soru' })).toBeVisible();
    main = page.getByRole('main');
    await main.getByRole('button', { name: T.thread.withdraw }).click();
    await page
      .getByRole('alertdialog', { name: T.thread.withdrawTitle })
      .getByRole('button', { name: T.thread.withdrawConfirm, exact: true })
      .click();
    await expect(
      main.getByRole('status').filter({ hasText: T.notes.company.withdrawn }),
    ).toBeVisible();
    await expect(main.getByRole('heading', { level: 2, name: 'Kısa bir soru' })).toBeFocused();
    await expect(main.getByRole('textbox')).toHaveCount(0);
  });

  test('izleme kaydında talebin durumu; dar ekranda liste → talep → liste', async ({ page }) => {
    await page.goto(`${COMPANY}/etkinlikler/takip/${COMPANY_ID}`);
    let main = await loadedMain(page);
    const card = main.getByRole('region', { name: tr.company.pipeline.inquiry.title.club });
    await expect(card.getByText(T.statuses.company.accepted, { exact: true })).toBeVisible();
    await expect(card.getByRole('button')).toHaveCount(0);
    await auditEverywhere(page, 'izleme kaydı');
    await card.getByRole('link', { name: T.write.open }).click();
    await expect(page.getByRole('heading', { level: 2, name: ACCEPTED_SUBJECT })).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    main = page.getByRole('main');
    // Dar ekranda talebin üstünde bütün liste değil, dönüş bağlantısı durur.
    await expect(main.getByRole('navigation', { name: T.list.title, exact: true })).toBeHidden();
    await main.getByRole('link', { name: T.list.back }).click();
    await expect(main.getByRole('navigation', { name: T.list.title, exact: true })).toBeVisible();
    await expect(main.getByText(ACCEPTED_SUBJECT)).toBeVisible();
  });
});
