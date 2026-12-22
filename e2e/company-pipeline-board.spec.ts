import type { Locator, Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import { COMPANY_ID } from './fixtures';
import { FULL_BOARD_SESSION_VALUE } from './pipeline';
import { expect, loadedMain, test } from './test';

/**
 * WEB-201: panonun kartlarında ad ve kulüp okunur. Dolu pano (`FULL_BOARD_SESSION_VALUE`) gerçek düzende ölçülür:
 * satıra sığabilecek hiçbir kelime bölünmez, hiçbir metin kesilmez, hiçbir öğe kartının ya da sütununun dışına
 * çıkmaz, sayfa yana taşmaz. Aynı düzende sürükle-bırak ve klavyeyle taşıma da sınanır.
 */
const T = tr.company.pipeline;
const CLOSED = [T.stages.won, T.stages.lost];

test.use({ extraHTTPHeaders: { cookie: `__Host-koro_session=${FULL_BOARD_SESSION_VALUE}` } });

/** Görünen sütun ve kartlardaki sorunlar: bölünen kelime, kesilen metin, sütunun ya da kartın dışına taşan öğe. */
function boardProblems(main: Locator) {
  return main.locator('[data-stage]').evaluateAll((columns) => {
    const problems: string[] = [];
    for (const column of columns) {
      const box = column.getBoundingClientRect();
      if (box.width === 0) continue;
      for (const el of column.querySelectorAll('h2, h2 + button, li')) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && (r.left < box.left - 1 || r.right > box.right + 1)) {
          problems.push(
            `${column.getAttribute('data-stage')}: sütunun dışında "${el.textContent}"`,
          );
        }
      }
    }
    const cards = columns.flatMap((column) => [...column.querySelectorAll('li')]);
    for (const card of cards) {
      const box = card.getBoundingClientRect();
      if (box.width === 0) continue;
      const cardStyle = getComputedStyle(card);
      const cardWidth =
        card.clientWidth - parseFloat(cardStyle.paddingLeft) - parseFloat(cardStyle.paddingRight);
      const title = card.querySelector('h3')!.textContent;
      for (const el of card.querySelectorAll<HTMLElement>('h3, p')) {
        if (el.scrollWidth > el.clientWidth) problems.push(`${title}: kesik "${el.textContent}"`);
        const style = getComputedStyle(el);
        const line = cardWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const text = walker.currentNode as Text;
          for (const word of text.data.matchAll(/\S+/g)) {
            const range = document.createRange();
            range.setStart(text, word.index);
            range.setEnd(text, word.index + word[0].length);
            const rects = [...range.getClientRects()];
            const lines = new Set(rects.map((r) => Math.round(r.top)));
            // Kartın bütün genişliğine tek başına sığmayan kelime kırılabilir.
            const width = rects.reduce((sum, r) => sum + r.width, 0);
            if (lines.size > 1 && width <= line) problems.push(`${title}: bölünen "${word[0]}"`);
          }
        }
      }
      for (const el of card.querySelectorAll('h3, p, button, span')) {
        const r = el.getBoundingClientRect();
        if (r.width > 2 && (r.left < box.left - 1 || r.right > box.right + 1)) {
          problems.push(`${title}: kartın dışında "${el.textContent}"`);
        }
      }
    }
    return problems;
  });
}

async function expectNoPageOverflow(page: Page, at: string) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    `${at}: sayfa yana taşıyor`,
  ).toBeLessThanOrEqual(0);
}

async function expectReadable(page: Page, main: Locator, at: string) {
  expect(await boardProblems(main), at).toEqual([]);
  await expectNoPageOverflow(page, at);
}

async function openBoard(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`/sirket/${COMPANY_ID}/etkinlikler/takip`);
  return loadedMain(page);
}

const column = (main: Locator, stage: string) =>
  main.getByRole('region', { name: new RegExp(`^${stage}`) });

for (const width of [1280, 1440, 1920]) {
  test(`${width} px: beş sütunda adlar bölünmez; kapanan sütunlar kapalı ve açık`, async ({
    page,
  }) => {
    const main = await openBoard(page, width);
    const cards = main.locator('[data-stage] li:visible');
    await expect(cards).toHaveCount(9);
    await expectReadable(page, main, `${width} px, kapanan sütunlar kapalı`);
    for (const stage of CLOSED) {
      await column(main, stage).getByRole('button', { name: T.board.expand, exact: true }).click();
    }
    await expect(cards).toHaveCount(13);
    await expectReadable(page, main, `${width} px, kapanan sütunlar açık`);
  });
}

for (const width of [390, 1024]) {
  test(`${width} px: tek sütunda her aşamada adlar bölünmez`, async ({ page }) => {
    const main = await openBoard(page, width);
    const switcher = main.getByRole('group', { name: T.board.stageSwitch });
    for (const stage of Object.values(T.stages)) {
      await switcher.getByRole('button', { name: new RegExp(`^${stage}`) }).click();
      await expect(column(main, stage)).toBeVisible();
      await expect(main.locator('[data-stage] li:visible').first()).toBeVisible();
      await expectReadable(page, main, `${width} px, ${stage}`);
    }
  });
}

test('1280 px: kart sürüklenerek taşınır; klavyeyle kapanan sütuna taşınan kartın düğmesi odakta ve görünürde', async ({
  page,
}) => {
  const main = await openBoard(page, 1280);
  const card = (stage: string, title: string) =>
    column(main, stage).getByRole('listitem').filter({ hasText: title });
  const menuButton = (stage: string, title: string) =>
    column(main, stage).getByRole('button', { name: `${T.board.move}: ${title}` });

  const dragged = 'Bahar Kariyer Zirvesi';
  // Sütunun üst kenarına bırakılır: ortası ekranın dışındaysa Playwright sürüklerken sayfayı kaydırır.
  await card(T.stages.interested, dragged).dragTo(column(main, T.stages.negotiating), {
    targetPosition: { x: 60, y: 20 },
  });
  await expect(menuButton(T.stages.negotiating, dragged)).toBeFocused();
  await expect(card(T.stages.interested, dragged)).toHaveCount(0);

  // Anlaşıldı açıkken kart klavyeyle en sağdaki sütuna taşınır: sütun açılır, beş sütun da açıktır.
  await column(main, T.stages.won)
    .getByRole('button', { name: T.board.expand, exact: true })
    .click();
  const moved = 'Yapay Zekâ Paneli';
  await menuButton(T.stages.contacted, moved).focus();
  await page.keyboard.press('Enter');
  const target = page.getByRole('menuitemradio', { name: T.stages.lost });
  await expect(target).toBeVisible();
  await page.keyboard.press('End');
  await expect(target).toBeFocused();
  await page.keyboard.press('Enter');
  await page
    .getByRole('dialog', { name: T.lostDialog.title })
    .getByRole('button', { name: T.lostDialog.confirm })
    .press('Enter');
  await expect(menuButton(T.stages.lost, moved)).toBeFocused();
  await expect(menuButton(T.stages.lost, moved)).toBeInViewport({ ratio: 1 });
  await expectReadable(page, main, '1280 px, taşımadan sonra');
});
