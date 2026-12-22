import type { Locator } from '@playwright/test';

import en from '@/messages/en.json' with { type: 'json' };
import tr from '@/messages/tr.json' with { type: 'json' };

import { expect, test } from './test';

/**
 * WEB-195: arama kutusunun yer tutucusu kesilmez (Semih, koro-design#6): ana sayfa vitrini ve üst çubuk araması,
 * Türkçe ve İngilizce, açık ve gece, 360–1440 px. Tarayıcı kesilen yer tutucuyu `scrollWidth`'e yansıtmaz; metin aynı
 * yazı tipiyle ayrıca ölçülür, girdinin iç genişliğiyle karşılaştırılır.
 */
const WIDTHS = [360, 390, 640, 768, 1024, 1440];
const LOCALES = [
  { ad: 'tr', prefix: '', m: tr },
  { ad: 'en', prefix: '/en', m: en },
] as const;

async function placeholderRoom(input: Locator) {
  await input.page().evaluate(() => document.fonts.ready);
  return input.evaluate((node: HTMLInputElement) => {
    const style = getComputedStyle(node);
    const probe = document.createElement('span');
    probe.textContent = node.placeholder;
    probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre';
    for (const name of ['fontFamily', 'fontSize', 'fontWeight', 'letterSpacing'] as const) {
      probe.style[name] = getComputedStyle(node, '::placeholder')[name];
    }
    document.body.append(probe);
    const text = probe.getBoundingClientRect().width;
    probe.remove();
    const inner =
      node.clientWidth -
      Number.parseFloat(style.paddingLeft) -
      Number.parseFloat(style.paddingRight);
    return { text, inner };
  });
}

async function expectPlaceholderFits(input: Locator, placeholder: string, label: string) {
  await expect(input, label).toBeVisible();
  await expect(input, label).toHaveAttribute('placeholder', placeholder);
  const { text, inner } = await placeholderRoom(input);
  expect(text, `${label}: ölçüm`).toBeGreaterThan(100);
  expect(inner, `${label}: yer tutucu ${text.toFixed(1)} px, kutu ${inner} px`).toBeGreaterThan(
    text,
  );
}

for (const { ad, prefix, m } of LOCALES) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`${ad}, ${colorScheme}`, () => {
      test.use({ colorScheme });

      test('ana sayfa araması yer tutucuyu kesmez', async ({ page }) => {
        await page.goto(prefix || '/');
        const search = page.getByRole('main').getByRole('search');
        await expect(search.getByRole('searchbox')).toBeVisible();
        // Kutuyu daraltan, seçicinin en uzun seçeneğidir (canlıda ~200 üniversite; taklitteki adlar kısa).
        await search.getByRole('combobox').evaluate((node: HTMLSelectElement) => {
          node.add(
            new Option('Afyonkarahisar Sağlık Bilimleri Üniversitesi (Uzun Ad Örneği)', 'uzun'),
          );
        });
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 900 });
          await expectPlaceholderFits(
            search.getByRole('searchbox'),
            m.events.searchLabel,
            `${width} px`,
          );
          const { scroll, select, room } = await page.evaluate(() => {
            const node = document.querySelector<HTMLSelectElement>('#ana-sayfa-universite')!;
            const style = getComputedStyle(node);
            const probe = document.createElement('span');
            probe.textContent = node.options[0]!.text;
            probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre';
            probe.style.font = style.font;
            document.body.append(probe);
            const text = probe.getBoundingClientRect().width;
            probe.remove();
            return {
              scroll: document.documentElement.scrollWidth,
              select: text,
              room:
                node.clientWidth -
                Number.parseFloat(style.paddingLeft) -
                Number.parseFloat(style.paddingRight),
            };
          });
          expect(scroll, `${width} px: yatay taşma`).toBeLessThanOrEqual(width);
          expect(room, `${width} px: "Tüm üniversiteler" kesilmez`).toBeGreaterThanOrEqual(select);
        }
      });

      test('üst çubuk araması yer tutucuyu kesmez', async ({ page }) => {
        // Kutu yalnız oturumsuz ve ≥ 1024 px; altında büyüteç düğmesi (`SiteSearchButton`) var.
        await page.goto(`${prefix}/kaynaklar`);
        const input = page.getByRole('banner').getByRole('searchbox');
        // Oturum okunurken üst çubuğun yedeği durur (`PublicHeader`); React yerini load'dan sonra değiştirebilir (~300 ms
        // toplu gösterim), kopan kutunun ölçüsü yoktur. Yedekte "Giriş yap" basılmaz (`SESSION_PENDING_CLASS`).
        await expect(
          page.getByRole('banner').getByRole('link', { name: m.site.account.signIn }),
          'gerçek üst çubuk geldi',
        ).toHaveCSS('pointer-events', 'auto');
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 900 });
          if (width < 1024) {
            await expect(input).toBeHidden();
            await expect(
              page.getByRole('banner').getByRole('link', { name: m.site.search.submit }),
            ).toBeVisible();
          } else {
            await expectPlaceholderFits(input, m.site.search.placeholder, `${width} px`);
            // Kutuya yer açılırken ana menü de kesilmez (yatay kaymaz).
            const nav = page.getByRole('banner').getByRole('list').first();
            const hidden = await nav.evaluate((node) => node.scrollWidth - node.clientWidth);
            expect(hidden, `${width} px: ana menü kesilmez`).toBeLessThanOrEqual(0);
          }
        }
      });
    });
  }
}
