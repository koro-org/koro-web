import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import { COMPANY_ID } from './fixtures';
import { EXPORT_FILE_NAME } from './pipeline';
import { expect, loadedMain, test } from './test';

/**
 * WEB-187: şirket paneli › Etkinlikler › İzlenenler. Takvimde bugünkü "Bahar Kariyer Günü"nü izlemeye al → İzlenenler panosunda
 * İlgileniliyor'da gör → klavyeyle ("Aşamayı değiştir" menüsü) Görüşülüyor'a taşı → kartı aç, Telefon notu ekle →
 * zaman çizelgesinde not ve aşama değişikliği. Taklit durumludur (`e2e/pipeline.ts`): başta tek kayıt var ("Yapay
 * Zekâ Paneli", Talep iletildi, sonraki adımı gecikmiş). Her durumda axe (WCAG 2.2 AA) kritik/ciddi/orta ihlal 0.
 */
const COMPANY = `/sirket/${COMPANY_ID}`;
const T = tr.company.pipeline;
const EVENT = 'Bahar Kariyer Günü';
const SEED = 'Yapay Zekâ Paneli';
/** Kart ayrıntısının adresi (`/takip/<kayıt kimliği>`). */
const DETAIL = new RegExp(`${COMPANY}/etkinlikler/takip/[0-9a-f-]{36}$`);

test.use({ signedIn: true });

/** Süren (sonlu) canlandırmaların bitmesini bekler. */
async function settle(page: Page) {
  await page.evaluate(async () => {
    const ending = document
      .getAnimations()
      .filter(
        (a) =>
          a.playState === 'running' &&
          Number.isFinite(Number(a.effect?.getComputedTiming().endTime)),
      );
    await Promise.all(ending.map((a) => a.finished.catch(() => undefined)));
  });
}

async function expectNoAxeViolations(page: Page, label: string) {
  await settle(page);
  // İstemci gezinmesinde Next sayfa başlığını gövdeden sonra gönderebilir; arada `<title>` yoktur.
  await expect(page).toHaveTitle(/\S/);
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

test.describe('geniş ekran', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('izlemeye al → panoda gör → klavyeyle aşama değiştir → not ekle → zaman çizelgesi', async ({
    page,
  }) => {
    // 1. Takvim: bugünkü etkinliğin yan panelinde "İzlemeye al".
    await page.goto(`${COMPANY}/etkinlikler?gorunum=liste`);
    let main = await loadedMain(page);
    await main.getByRole('link', { name: EVENT }).click();
    const panel = page.getByRole('dialog', { name: EVENT });
    await expect(panel.getByRole('heading', { name: T.tracking.title, exact: true })).toBeVisible();
    await panel.getByRole('button', { name: T.tracking.start }).click();
    await expect(panel.getByRole('combobox', { name: T.fields.stage, exact: true })).toHaveValue(
      'interested',
    );
    await expect(panel.getByText(T.notes.kvkk)).toBeVisible();
    const card = panel.getByRole('link', { name: T.tracking.openCard });
    await expect(card).toBeVisible();
    await expectNoAxeViolations(page, 'yan panel izleme');
    await page.keyboard.press('Escape');

    // WEB-188: "Yalnız izlenenler" ve aşama süzgecini Go uygular; izlemeye alınan etkinlik çip/kartta aşamasıyla.
    await page.goto(`${COMPANY}/etkinlikler?gorunum=liste&takipte=1&asama=interested`);
    main = await loadedMain(page);
    const trackedRow = main.getByRole('article').filter({ hasText: EVENT });
    await expect(trackedRow.getByText(T.stages.interested)).toBeVisible();
    await expect(main.getByRole('article')).toHaveCount(1);

    // 2. İzlenenler sekmesi: pano, İlgileniliyor sütununda kart.
    await page.goto(`${COMPANY}/etkinlikler/takip`);
    main = await loadedMain(page);
    await expect(
      main.getByRole('link', { name: tr.org.nav.tabs.pipeline, exact: true }),
    ).toHaveAttribute('aria-current', 'page');
    const interested = main.getByRole('region', { name: new RegExp(`^${T.stages.interested}`) });
    await expect(interested.getByRole('link', { name: EVENT })).toBeVisible();
    const contacted = main.getByRole('region', { name: new RegExp(`^${T.stages.contacted}`) });
    await expect(contacted.getByRole('link', { name: SEED })).toBeVisible();
    await expect(contacted.getByText(new RegExp(T.overdue))).toBeVisible();
    await expectNoAxeViolations(page, 'pano');

    // 3. Klavye: "Aşamayı değiştir" menüsü → Görüşülüyor.
    await interested.getByRole('button', { name: `${T.board.move}: ${EVENT}` }).focus();
    await page.keyboard.press('Enter');
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitemradio', { name: T.stages.interested })).toBeFocused();
    // Açılış canlandırması bitince oklar (insan hızında; canlandırma sürerken ikinci ok yutulabiliyor).
    await settle(page);
    await page.keyboard.press('ArrowDown');
    await expect(menu.getByRole('menuitemradio', { name: T.stages.contacted })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(menu.getByRole('menuitemradio', { name: T.stages.negotiating })).toBeFocused();
    await page.keyboard.press('Enter');
    const negotiating = main.getByRole('region', { name: new RegExp(`^${T.stages.negotiating}`) });
    const moved = negotiating.getByRole('button', { name: `${T.board.move}: ${EVENT}` });
    await expect(moved).toBeFocused();
    await expect(interested.getByRole('link', { name: EVENT })).toHaveCount(0);
    await expect(main.getByRole('status')).toHaveText(
      T.board.moved.replace('{title}', EVENT).replace('{stage}', T.stages.negotiating),
    );

    // 4. Kart ayrıntısı: Telefon notu ekle → zaman çizelgesinde not ve aşama değişikliği.
    await negotiating.getByRole('link', { name: EVENT }).click();
    // İstemci geçişinden sonra önceki sayfa bir süre gizli (Activity) olarak DOM'da kalabilir: `loadedMain`'in tek
    // `<main>` denetimi yerine görünen ana bölüm (erişilebilirlik ağacındaki tek `main`) alınır.
    await expect(page).toHaveURL(DETAIL);
    await expect(page.getByRole('heading', { level: 1, name: EVENT })).toBeVisible();
    main = page.getByRole('main');
    await expect(main.getByText(T.notes.kvkk)).toBeVisible();
    await main.getByRole('radio', { name: T.noteKinds.call }).check();
    await main.getByLabel(T.notes.body).fill('Kulüp başkanıyla stant için görüşüldü.');
    await main.getByRole('button', { name: T.notes.add }).click();
    const timeline = main.getByRole('list', { name: T.timeline.title });
    await expect(timeline.getByText('Kulüp başkanıyla stant için görüşüldü.')).toBeVisible();
    await expect(timeline.getByText(/aşamayı Görüşülüyor yaptı/)).toBeVisible();
    await expect(main.getByRole('combobox', { name: T.fields.stage, exact: true })).toHaveValue(
      'negotiating',
    );
    await expectNoAxeViolations(page, 'kart ayrıntısı');

    // 5. Liste görünümü: aynı kayıt, aşama çipiyle; "Excel'e aktar (CSV)" dosyayı sunucunun adıyla indirir (WEB-188).
    await page.goto(`${COMPANY}/etkinlikler/takip?gorunum=liste`);
    main = await loadedMain(page);
    const row = main.getByRole('row', { name: new RegExp(EVENT) });
    await expect(row.getByText(T.stages.negotiating)).toBeVisible();
    await expectNoAxeViolations(page, 'liste');
    const download = page.waitForEvent('download');
    await main.getByRole('button', { name: T.export.action }).click();
    expect((await download).suggestedFilename()).toBe(EXPORT_FILE_NAME);

    // 6. Kaydı sil (onay penceresi): İzlenenler'e döner, kayıt panoda yok. Taklit başlangıç hâline döner (yinelemeler).
    await row.getByRole('link', { name: EVENT }).click();
    await expect(page).toHaveURL(DETAIL);
    await expect(page.getByRole('heading', { level: 1, name: EVENT })).toBeVisible();
    main = page.getByRole('main');
    await main.getByRole('button', { name: T.delete.action }).click();
    const confirm = page.getByRole('alertdialog', { name: T.delete.title });
    await confirm.getByRole('button', { name: T.delete.confirm }).click();
    await expect(page).toHaveURL(new RegExp(`${COMPANY}/etkinlikler/takip$`));
    await expect(page.getByRole('link', { name: SEED })).toBeVisible();
    main = page.getByRole('main');
    await expect(main.getByRole('link', { name: SEED })).toBeVisible();
    await expect(main.getByRole('link', { name: EVENT })).toHaveCount(0);
  });
});

test.describe('Koro bağlantıları (WEB-188)', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('kart ayrıntısı: Siparişler, "Anlaşıldı" önerisi ve Koro satırı siparişe bağlı', async ({
    page,
  }) => {
    await page.goto(`${COMPANY}/etkinlikler/takip`);
    let main = await loadedMain(page);
    await main.getByRole('link', { name: SEED }).click();
    await expect(page.getByRole('heading', { level: 1, name: SEED })).toBeVisible();
    main = page.getByRole('main');
    const orders = main.getByRole('region', { name: T.orders.title });
    await expect(orders.getByRole('link', { name: 'Sipariş KR8F2K' })).toHaveAttribute(
      'href',
      new RegExp(`${COMPANY}/siparisler/`),
    );
    await expect(orders.getByRole('button', { name: T.orders.markWon })).toBeVisible();
    const timeline = main.getByRole('list', { name: T.timeline.title });
    const koro = timeline
      .getByRole('listitem')
      .filter({ hasText: T.timeline.activity.order_placed });
    await expect(koro.getByText(T.timeline.koro, { exact: true })).toBeVisible();
    await expect(koro.getByRole('link', { name: 'Sipariş KR8F2K' })).toBeVisible();
    await expectNoAxeViolations(page, 'kart ayrıntısı siparişler');
  });
});

test('360 px: pano aşama düğmelerine döner, yatay kaydırma yok; kart ayrıntısı tek sütun', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`${COMPANY}/etkinlikler/takip`);
  const main = await loadedMain(page);
  const switcher = main.getByRole('group', { name: T.board.stageSwitch });
  await switcher.getByRole('button', { name: new RegExp(`^${T.stages.contacted}`) }).click();
  const contacted = main.getByRole('region', { name: new RegExp(`^${T.stages.contacted}`) });
  await expect(contacted.getByRole('link', { name: SEED })).toBeVisible();
  await expect(main.getByRole('region', { name: new RegExp(`^${T.stages.won}`) })).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await expectNoAxeViolations(page, '360 pano');

  await contacted.getByRole('link', { name: SEED }).click();
  await expect(page.getByRole('heading', { level: 1, name: SEED })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await expectNoAxeViolations(page, '360 kart ayrıntısı');
});
