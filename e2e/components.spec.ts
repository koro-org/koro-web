import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import { expect, test } from './test';

/**
 * Bileşen önizlemesi (WEB-093, `/bilesenler`; `playwright.config.ts` `KORO_COMPONENT_PREVIEW=on`). Sayfanın durağan
 * hâli rota envanterinde (`mobile-a11y.spec.ts`) denetlenir; burada katmanlar açılır: diyalog, onay penceresi, yan
 * panel, menü, açılır kutu, ipucu, komut paleti, bildirim ve tema seçici. Her test sonunda konsolda CSP ihlali
 * olmamalı (`test.ts` fikstürü): Radix'in kaydırma kilidi `<style>`'ı nonce'lu, konumlama stilleri CSSOM'la.
 */
const p = tr.componentPreview;
const TOASTS = tr.ui.toastRegion.replace('{hotkey}', 'F8');
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectNoAxeViolations(page: Page, include: string) {
  const { violations } = await new AxeBuilder({ page })
    .include(include)
    .options({ runOnly: { type: 'tag', values: AXE_TAGS } })
    .analyze();
  const blocking = violations
    .filter((v) => ['critical', 'serious', 'moderate'].includes(v.impact ?? ''))
    .map((v) => ({ rule: v.id, targets: v.nodes.slice(0, 5).map((n) => n.target.join(' ')) }));
  expect(blocking, `${include}: axe ihlali`).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/bilesenler');
  await expect(page.getByRole('heading', { level: 1, name: p.title })).toBeVisible();
  await page.waitForLoadState('networkidle');
  // Hidrasyon bitti. React hidrasyon öncesi tıklamaları yeniden oynatır ama `document` kısayol dinleyicisi (⌘K)
  // `OverlayDemos`'un efektinde bağlanır; erken basılan tuş kaybolur. Kök düzendeki bildirim alanı (`Toaster`) sayfa
  // bölümünden önce hidrasyonunu bitirebildiği için yetmez (WEB-106): paletin düğmesindeki işaret beklenir.
  await expect(page.getByRole('region', { name: TOASTS })).toBeAttached();
  await expect(page.locator('button[aria-keyshortcuts][data-shortcut-ready]')).toBeAttached();
});

test('diyalog: açılır, odak içeride, Esc kapatır, kaydırma kilidi nonce’lu', async ({ page }) => {
  await page.getByRole('button', { name: p.dialog.trigger }).click();
  const dialog = page.getByRole('dialog', { name: p.dialog.title });
  await expect(dialog).toBeVisible();
  // react-remove-scroll-bar'ın <style>'ı eklendi ve nonce taşıyor (yoksa CSP engeller, fikstür yakalar).
  const styleNonce = await page.evaluate(
    () => [...document.head.querySelectorAll('style')].filter((s) => s.nonce).length,
  );
  expect(styleNonce).toBeGreaterThan(0);
  await expectNoAxeViolations(page, '[role="dialog"]');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('onay penceresi: odak vazgeçmede, onay bildirim gösterir', async ({ page }) => {
  await page.getByRole('button', { name: p.alert.trigger }).click();
  const alert = page.getByRole('alertdialog', { name: p.alert.title });
  await expect(alert).toBeVisible();
  await expect(alert.getByRole('button', { name: p.alert.cancel })).toBeFocused();
  await expectNoAxeViolations(page, '[role="alertdialog"]');
  await alert.getByRole('button', { name: p.alert.confirm }).click();
  await expect(alert).toBeHidden();
  await expect(page.getByRole('region', { name: TOASTS }).getByText(p.alert.done)).toBeVisible();
});

test('yan panel ve açılır menü', async ({ page }) => {
  await page.getByRole('button', { name: p.sheet.trigger }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('button', { name: p.sheet.approve })).toBeVisible();
  await expectNoAxeViolations(page, '[role="dialog"]');
  await sheet.getByRole('button', { name: tr.ui.close }).click();
  await expect(sheet).toBeHidden();

  await page.getByRole('button', { name: p.menu.trigger, exact: true }).click();
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem', { name: p.menu.edit })).toBeVisible();
  // Açılırken yarı saydam olan menünün renklerini animasyon bitince ölç.
  await menu.evaluate(async (element) => {
    await Promise.all(element.getAnimations().map((animation) => animation.finished));
  });
  await expectNoAxeViolations(page, '[role="menu"]');
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
});

test('açılır kutu ve ipucu', async ({ page }) => {
  // "Keşif" bölümündeki filtre çubuğunun "Filtre" penceresi düğmesi de aynı adı taşır: açılır kutu "Katmanlar"da.
  await page
    .getByRole('region', { name: p.overlays })
    .getByRole('button', { name: tr.ui.filter, exact: true })
    .click();
  await expect(page.getByRole('combobox', { name: p.popover.status })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: p.tooltip.trigger }).focus();
  await expect(page.getByRole('tooltip')).toHaveText(p.tooltip.content);
});

test('komut paleti: Ctrl+K açar, Türkçe arama süzer, seçim bildirim gösterir', async ({ page }) => {
  await page.keyboard.press('ControlOrMeta+k');
  const palette = page.getByRole('dialog', { name: tr.ui.commandTitle });
  await expect(palette).toBeVisible();
  await page.keyboard.type('kaynagi');
  await expect(palette.getByRole('option')).toHaveCount(1);
  await expectNoAxeViolations(page, '[role="dialog"]');
  await page.keyboard.press('Enter');
  await expect(palette).toBeHidden();
  await expect(
    page.getByRole('region', { name: TOASTS }).getByText(p.command.runSource),
  ).toBeVisible();
});

test('veri tablosu: sıralama, seçim, satır menüsü, sütun gizleme', async ({ page }) => {
  const table = page.getByRole('table', { name: p.table.caption });
  await page.setViewportSize({ width: 1280, height: 900 });
  await table.getByRole('button', { name: p.table.name }).click();
  await expect(table.getByRole('rowheader').first()).toHaveText('Ağaç Dikme Gönüllüleri');
  await table.getByRole('checkbox', { name: 'Robotik Kulübü satırını seç' }).check();
  await expect(page.getByText('1 seçili')).toBeVisible();
  await table.getByRole('button', { name: 'Robotik Kulübü için işlemler' }).click();
  await expect(page.getByRole('menuitem', { name: p.table.runNow })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: tr.ui.columns }).click();
  await page.getByRole('menuitemcheckbox', { name: p.table.kind }).click();
  await page.keyboard.press('Escape');
  await expect(table.getByRole('columnheader', { name: p.table.kind })).toHaveCount(0);
});

test('tema seçici: gece teması <html>’e yazılır, katmanlar o temayla açılır', async ({ page }) => {
  await page.getByRole('button', { name: p.theme.gece, exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'gece');
  await page.getByRole('button', { name: p.toast.error }).click();
  await expect(
    page.getByRole('region', { name: TOASTS }).getByText(p.toast.errorTitle),
  ).toBeVisible();
  await expectNoAxeViolations(page, 'main');
});

test('panel rozetlerinin her temada görünür çerçevesi var (WEB-155)', async ({ page }) => {
  await page.getByRole('button', { name: p.density.panel, exact: true }).click();
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const theme of ['beyaz', 'mavi', 'gece']) {
      const matrix = page.locator(`section[data-theme="${theme}"]`);
      const badges = matrix.locator('[data-slot="badge"]');
      expect(await badges.count()).toBeGreaterThanOrEqual(5);
      const unframed = await badges.evaluateAll((items) =>
        items
          .filter((item) => {
            const style = getComputedStyle(item);
            return style.borderTopWidth === '0px' || style.borderTopColor === 'rgba(0, 0, 0, 0)';
          })
          .map((item) => item.textContent),
      );
      expect(unframed, `${theme} · ${width}`).toEqual([]);
    }
  }
});
