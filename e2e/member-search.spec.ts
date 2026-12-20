import tr from '@/messages/tr.json' with { type: 'json' };

import { CLUB_ID, E2E_RATE_LIMITED_QUERY, EVENT_ID } from './fixtures';
import { expect, loadedMain, test } from './test';

/**
 * WEB-190: kulüp üyelerinde ada göre arama Go'da (BE-285 `queryOrgMembers`, ad gövdede) ve kayıt süzgecinin sayıları
 * liste yanıtından (BE-284 `status_counts`). Taklit: `e2e/fixtures.ts` `CLUB_MEMBERS`, `REGISTRATION_STATUS_COUNTS`.
 */
test.use({ signedIn: true, viewport: { width: 1280, height: 800 } });

const S = tr.members.search;

test('üye araması iki harften sonra Go’da yapılır; ad ve imleç adrese girmez, seyrek eşleşmede devam edilir', async ({
  page,
}) => {
  const path = `/kulup/${CLUB_ID}/uyeler`;
  await page.goto(path);
  const main = await loadedMain(page);
  await expect(main.getByRole('article')).toHaveCount(3);
  const box = main.getByRole('searchbox', { name: S.label, exact: true });
  const searches: unknown[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith(`/api/v1/orgs/${CLUB_ID}/members/search`)) {
      searches.push(request.postDataJSON());
    }
  });

  // Tek harf: istek yok, ipucu (kutu etkileşime hazır olana dek yeniden dener).
  await expect(async () => {
    await box.fill('k');
    await expect(main.getByRole('status')).toHaveText(S.short, { timeout: 1000 });
  }).toPass();
  await expect(main.getByRole('article')).toHaveCount(3);

  // "kaya": ilk tarama partisinde eşleşme yok ama devam imleci var → boş sayfa + "Daha fazla göster".
  await box.fill('kaya');
  await expect(main.getByRole('status')).toContainText('Şimdiye dek bu adla kimse bulunmadı.');
  await expect(main.getByRole('article')).toHaveCount(0);
  await main.getByRole('button', { name: tr.forms.loadMore, exact: true }).click();
  await expect(main.getByRole('article', { name: 'Ece Kaya' })).toBeVisible();
  await expect(main.getByRole('status')).toHaveText('1 kişi bulundu.');
  expect(searches).toEqual([
    { q: 'kaya', limit: 100 },
    { q: 'kaya', limit: 100, cursor: 'e2e-uye-arama-2' },
  ]);

  // Türkçe harf ve sıra katlanır (Go'daki gibi).
  await box.fill('ÇELİK ışıl');
  await expect(main.getByRole('article', { name: 'Işıl Çelik' })).toBeVisible();
  await expect(main.getByRole('article')).toHaveCount(1);

  // Hız sınırı kibar bir iletiyle; liste boşaltılır.
  await box.fill(E2E_RATE_LIMITED_QUERY);
  await expect(main.getByRole('alert')).toHaveText(S.rateLimited);
  await expect(main.getByRole('article')).toHaveCount(0);

  // Kutu boşalınca liste geri gelir; adres hiç değişmedi.
  await box.fill('');
  await expect(main.getByRole('article')).toHaveCount(3);
  expect(new URL(page.url()).pathname).toBe(path);
  expect(new URL(page.url()).search).toBe('');
});

test('kayıt süzgecinin sayıları liste yanıtından; 100’ü aşan toplam tam yazılır', async ({
  page,
}) => {
  await page.goto(`/kulup/${CLUB_ID}/etkinlikler/${EVENT_ID}/kayitlar`);
  const main = await loadedMain(page);
  const tabs = main.getByRole('navigation', {
    name: tr.eventsManage.registrations.statusFilter,
    exact: true,
  });
  await expect(tabs.getByRole('link')).toHaveText([
    'Tümü (1.234)',
    'Onay bekliyor (7)',
    'Bekleme listesi (12)',
  ]);
});
