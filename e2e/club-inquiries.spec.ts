import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import { CLUB_ID, COMPANY_ID, UNIVERSITY_ID } from './fixtures';
import { MOCK_API_PORT } from './global-setup';
import {
  ACCEPTED_SUBJECT,
  BLOCKED_COMPANY,
  INQUIRIES_MFA_SESSION_VALUE,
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
  await page.goto(`${COMPANY}/etkinlikler/takip`);
  main = await loadedMain(page);
  await expect(main.getByRole('link', { name: SEED })).toBeVisible();
  await expect(main.getByText(T.write.answered)).toHaveCount(0);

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
    await expect(menu.getByRole('link', { name: NAV.items.inquiries })).toHaveCount(0);
  }

  for (const path of [
    `${COMPANY}/konusmalar/kulupler`,
    `${COMPANY}/konusmalar/kulupler/${COMPANY_ID}`,
    `${CLUB}/talepler`,
    `${CLUB}/talepler/${CLUB_ID}`,
    `${CLUB}/talepler/engellenenler`,
    `${UNIVERSITY}/talepler`,
    `${UNIVERSITY}/talepler/${UNIVERSITY_ID}`,
    `${UNIVERSITY}/talepler/engellenenler`,
  ]) {
    await page.goto(path);
    main = await loadedMain(page);
    await expect(main.getByRole('heading', { level: 1 }), path).toHaveText(
      tr.errorPages.notFound.title,
    );
  }
});

test('açık, iki adımlı doğrulama eksik: Talepler menüde sayısız, sayfalar uyarıyı gösterir (WEB-210)', async ({
  page,
  context,
}) => {
  await context.setExtraHTTPHeaders({
    cookie: `__Host-koro_session=${INQUIRIES_MFA_SESSION_VALUE}`,
  });
  const F = tr.org.forbidden;
  for (const [path, item] of [
    [`${UNIVERSITY}/talepler`, NAV.items.inquiries],
    [`${UNIVERSITY}/talepler/${UNIVERSITY_ID}`, NAV.items.inquiries],
    [`${UNIVERSITY}/talepler/engellenenler`, NAV.items.inquiries],
    [`${CLUB}/talepler`, NAV.items.inquiries],
    [`${COMPANY}/konusmalar/kulupler`, NAV.items.messages],
    [`${COMPANY}/konusmalar/kulupler/${COMPANY_ID}`, NAV.items.messages],
    // "Kulübe yaz" girişleri: takvim ve izleme kaydı.
    [`${COMPANY}/etkinlikler?gorunum=liste`, NAV.items.messages],
    [`${COMPANY}/etkinlikler/takip/${COMPANY_ID}`, NAV.items.messages],
  ] as const) {
    await page.goto(path);
    const main = await loadedMain(page);
    await expect(main.getByRole('heading', { name: F.mfaTitle, exact: true }), path).toBeVisible();
    await expect(main.getByText(F.mfaVerifyBody, { exact: true }), path).toBeVisible();
    await expect(main.getByRole('button', { name: F.stepUp, exact: true }), path).toBeVisible();
    // Adı tam eşleşir: yanında sayı olsaydı bağlantının adına girerdi.
    const menu = page.getByRole('navigation', { name: tr.panel.nav, exact: true });
    await expect(menu.getByRole('link', { name: item, exact: true }), path).toBeVisible();
  }
  await page.goto(`${UNIVERSITY}/talepler`);
  await loadedMain(page);
  await auditEverywhere(page, 'Talepler, doğrulama eksik');

  // Kod girilince aynı adreste talepler gelir (taklit durumsuz: doğrulanmış oturum yeni çerez değeridir).
  await page.getByRole('button', { name: F.stepUp, exact: true }).click();
  const S = tr.security.stepUp;
  const dialog = page.getByRole('dialog', { name: S.title, exact: true });
  await context.setExtraHTTPHeaders({ cookie: `__Host-koro_session=${INQUIRIES_SESSION_VALUE}` });
  await dialog.getByLabel(S.code).fill('123456');
  await dialog.getByRole('button', { name: S.submit, exact: true }).click();
  await expect(page.locator('main#main').getByText(SENDER_COMPANY).first()).toBeVisible();
});

test('şikâyet kuyruğu: yazışma kapalıyken "Talep mesajı" süzgeci yok, eski şikâyet satırda (WEB-210)', async ({
  page,
  context,
}) => {
  const M = tr.admin.moderation;
  const QUEUE = '/admin/moderasyon/sikayetler';
  const type = M.targets.club_inquiry_message;
  const open = async (path: string) => {
    await page.goto(path);
    const main = await loadedMain(page);
    await main.locator('details > summary').click();
    const filter = main.getByRole('navigation', { name: M.reports.targetFilter, exact: true });
    await expect(filter.getByRole('link', { name: M.targets.message, exact: true })).toBeVisible();
    return { main, option: filter.getByRole('link', { name: type, exact: true }) };
  };
  const rows = '[data-slot="card-list-item"]';

  let { main, option } = await open(QUEUE);
  await expect(option).toHaveCount(0);
  await expect(main.locator(rows).filter({ hasText: type })).toHaveCount(1);

  // Eski bir bağlantıyla gelen süzgeç uygulanır, özetinde yazar ve temizlenebilir.
  ({ main, option } = await open(`${QUEUE}?hedef=club_inquiry_message`));
  await expect(option).toHaveCount(0);
  await expect(main.locator('details > summary')).toContainText(type);
  await expect(main.locator(rows)).toHaveCount(1);
  await main.getByRole('link', { name: tr.koro.panelSayfa.clearFilters, exact: true }).click();
  await expect(main.locator(rows)).toHaveCount(4);

  await context.setExtraHTTPHeaders({ cookie: `__Host-koro_session=${INQUIRIES_SESSION_VALUE}` });
  ({ option } = await open(QUEUE));
  await expect(option).toBeVisible();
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
        .getByRole('link', { name: NAV.items.inquiries }),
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

  test('kulüp: süzgeç, menü sayısı, şikâyet, bitirme (WEB-203)', async ({ page }) => {
    const menuLink = page
      .getByRole('navigation', { name: tr.panel.nav, exact: true })
      .getByRole('link', { name: NAV.items.inquiries });
    await page.goto(`${CLUB}/talepler`);
    let main = await loadedMain(page);
    // Bir talep yanıt bekliyor; kabul edilmiş yazışmada kulübün okumadığı mesaj yok.
    await expect(menuLink).toHaveAccessibleName(`${NAV.items.inquiries} 1 talep seni bekliyor`);

    // Süzgeç adreste; talep açılınca ve geri dönünce korunur.
    const filter = main.getByRole('navigation', { name: T.filter.label });
    await filter.getByRole('link', { name: T.filter.closed, exact: true }).click();
    await expect(main.getByText(T.filter.empty)).toBeVisible();
    await auditEverywhere(page, 'süzgeç boş');
    await filter.getByRole('link', { name: T.filter.waiting, exact: true }).click();
    await expect(main.getByText(RECEIVED_SUBJECT)).toBeVisible();
    await expect(main.getByText(ACCEPTED_SUBJECT)).toHaveCount(0);
    await filter.getByRole('link', { name: T.filter.open, exact: true }).click();
    await main.getByRole('link', { name: new RegExp(ACCEPTED_SUBJECT) }).click();
    await expect(page.getByRole('heading', { level: 2, name: ACCEPTED_SUBJECT })).toBeVisible();
    expect(new URL(page.url()).search).toBe('?durum=open');
    main = page.getByRole('main');
    await expect(filter.getByRole('link', { name: T.filter.open, exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );

    // Şikâyet: talebin kendisi seçili gelir, karşı tarafa bildirilmediği yazar; klavyeyle.
    const menu = main.getByRole('button', { name: T.thread.menu });
    await menu.focus();
    await page.keyboard.press('Enter');
    await page.getByRole('menuitem', { name: T.report.title }).press('Enter');
    const report = page.getByRole('dialog', { name: T.report.title });
    await expect(report.getByText(T.report.note)).toBeVisible();
    await expect(report.getByRole('radio', { name: new RegExp(T.report.whole) })).toBeChecked();
    await auditEverywhere(page, 'şikâyet penceresi');
    await report.getByRole('radio', { name: tr.feed.report.reasons.spam }).check();
    await report.getByRole('button', { name: tr.feed.report.submit }).click();
    await expect(page.getByText(tr.feed.report.created, { exact: true })).toBeVisible();
    await expect(menu).toBeFocused();

    // Bitirme: geri alınamaz, onay ister; sonra yazma kutusu yok, kimin bitirdiği yazar.
    await main.getByRole('button', { name: T.thread.end }).click();
    const end = page.getByRole('alertdialog', { name: T.thread.endTitle });
    await expect(end.getByRole('button', { name: T.thread.cancel })).toBeFocused();
    await end.getByRole('button', { name: T.thread.end }).click();
    await expect(
      main.getByRole('status').filter({ hasText: T.notes.host.ended.host }),
    ).toBeVisible();
    await expect(main.getByRole('heading', { level: 2, name: ACCEPTED_SUBJECT })).toBeFocused();
    await expect(main.getByRole('textbox')).toHaveCount(0);
    await auditEverywhere(page, 'biten yazışma');

    // Şirket: "Bitti", kulübün adıyla; kayıt yeniden yazmaya izin verir.
    await page.goto(`${COMPANY}/konusmalar/kulupler/${COMPANY_ID}`);
    main = await loadedMain(page);
    await expect(
      main.getByRole('status').filter({ hasText: 'Robotik Kulübü yazışmayı bitirdi.' }),
    ).toBeVisible();
    await expect(main.getByRole('textbox')).toHaveCount(0);
    await page.goto(`${COMPANY}/etkinlikler/takip/${COMPANY_ID}`);
    main = await loadedMain(page);
    const card = main.getByRole('region', { name: tr.company.pipeline.inquiry.title.club });
    await expect(card.getByText(T.statuses.ended, { exact: true })).toBeVisible();
    await expect(card.getByRole('button', { name: T.write.again })).toBeVisible();
  });

  test('kulüp bir şirketten talep almayı kapatır ve yeniden açar; şirkete söylenmez (WEB-203)', async ({
    page,
  }) => {
    // Şirketin kabul edilmiş yazışması üzerinden kapatılır.
    await page.goto(`${CLUB}/talepler/${COMPANY_ID}`);
    let main = await loadedMain(page);
    await main.getByRole('button', { name: T.thread.menu }).click();
    await page.getByRole('menuitem', { name: T.thread.block }).click();
    const confirm = page.getByRole('alertdialog');
    await expect(confirm.getByText(T.thread.blockBody)).toBeVisible();
    await auditEverywhere(page, 'kapatma onayı');
    await confirm.getByRole('button', { name: T.thread.blockConfirm }).click();
    await expect(main.getByRole('button', { name: T.thread.unblock })).toBeVisible();
    await expect(main.getByRole('textbox')).toHaveCount(0);

    // Şirket: olağan bir bitiş görür; yeni talebi nötr metinle geri çevrilir, engelden söz edilmez.
    await page.goto(`${COMPANY}/konusmalar/kulupler/${COMPANY_ID}`);
    main = await loadedMain(page);
    await expect(
      main.getByRole('status').filter({ hasText: 'Robotik Kulübü yazışmayı bitirdi.' }),
    ).toBeVisible();
    await expect(main).not.toContainText(/engel|talep almıyor/i);
    await page.goto(`${COMPANY}/etkinlikler/takip/${COMPANY_ID}`);
    main = await loadedMain(page);
    const card = main.getByRole('region', { name: tr.company.pipeline.inquiry.title.club });
    await card.getByRole('button', { name: T.write.again }).click();
    await card.getByRole('combobox', { name: T.form.topic }).selectOption('other');
    await card.getByRole('textbox', { name: T.form.subject, exact: true }).fill('Yeni bir teklif');
    await card
      .getByRole('textbox', { name: T.form.message, exact: true })
      .fill('Merhaba, yeniden görüşmek isteriz.');
    await card.getByRole('button', { name: T.form.submit }).click();
    await expect(card.getByRole('alert')).toContainText(tr.errors.messaging.inquiry_not_taken);
    await expect(card).not.toContainText(/engel/i);

    // Kulübün listesi: yeniden açılan şirket kalkar, odak listede kalır.
    await page.goto(`${CLUB}/talepler`);
    main = await loadedMain(page);
    await main.getByRole('link', { name: T.blocks.title }).click();
    await expect(page.getByRole('heading', { level: 1, name: T.blocks.title })).toBeVisible();
    main = page.getByRole('main');
    const list = main.getByRole('list', { name: T.blocks.title });
    await expect(list.getByRole('listitem')).toHaveCount(2);
    await auditEverywhere(page, 'talep alınmayan şirketler');
    await list
      .getByRole('listitem')
      .filter({ hasText: BLOCKED_COMPANY })
      .getByRole('button', { name: T.thread.unblock })
      .click();
    await expect(list.getByRole('listitem')).toHaveCount(1);
    await expect(list).toBeFocused();
    await list.getByRole('button', { name: T.thread.unblock }).click();
    await expect(main.getByText(T.blocks.empty)).toBeVisible();
  });

  test('takip panosu ve listesinde "Yanıt geldi", şirketin menü sayısı (WEB-203)', async ({
    page,
  }) => {
    for (const path of ['takip', 'takip?gorunum=liste']) {
      await page.goto(`${COMPANY}/etkinlikler/${path}`);
      const main = await loadedMain(page);
      await expect(main.getByText(T.write.answered, { exact: true })).toBeVisible();
      await auditEverywhere(page, path);
    }
    const messages = page
      .getByRole('navigation', { name: tr.panel.nav, exact: true })
      .getByRole('link', { name: NAV.items.messages });
    await expect(messages).toHaveAccessibleName(`${NAV.items.messages} 1 talepte yeni mesaj var`);
    // Talebi açmak okunmuş yapar: sayı yenilemeden kalkar.
    await page.goto(`${COMPANY}/konusmalar/kulupler`);
    await page
      .getByRole('main')
      .getByRole('link', { name: new RegExp(ACCEPTED_SUBJECT) })
      .click();
    await expect(page.getByRole('heading', { level: 2, name: ACCEPTED_SUBJECT })).toBeVisible();
    await expect(messages).toHaveAccessibleName(NAV.items.messages);
  });
});
