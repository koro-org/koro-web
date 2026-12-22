import { randomUUID } from 'node:crypto';

import tr from '@/messages/tr.json' with { type: 'json' };
import type { UniversityList } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

import { RUN } from './env';
import { accountEmail, api, apiResponse, registerAccount, signIn } from './session';
import { expect, test } from './test';

/**
 * Platform rolü olmayan hesap (WEB-205; kabul K6.1'in ikinci yarısı): 17'nin kullandığı yönetim uçlarının hepsi 403
 * `forbidden` döner (gövdeler geçerli: ret doğrulama hatasından değil yetkiden), yönetim sayfaları içerik göstermez.
 */
test('platform rolü olmayan hesap yönetim uçlarından 403 alır, ekranda yönetim içeriği görmez', async ({
  page,
}) => {
  const email = await registerAccount(page, 'student', { label: 'yetkisiz' });
  await signIn(page, email);
  const { user_id: self } = await api<{ user_id: string }>(page, 'GET', '/api/v1/me');
  const reason = 'Uçtan uca test: yetkisiz deneme';
  const today = new Date().toISOString().slice(0, 10);
  const id = randomUUID();

  const calls: [method: 'GET' | 'POST', path: string, body?: unknown][] = [
    [
      'POST',
      '/api/v1/admin/universities',
      { name: `Yetkisiz ${RUN}`, city: 'İstanbul', type: 'other', yok_code: `x-${RUN}` },
    ],
    ['POST', '/api/v1/admin/users/search', { q: email }],
    ['GET', `/api/v1/admin/users/${self}`],
    ['POST', `/api/v1/admin/users/${self}/suspend`, { reason }],
    ['GET', '/api/v1/admin/reports'],
    ['POST', `/api/v1/admin/posts/${id}/moderation`, { action: 'remove', reason_code: 'spam' }],
    ['POST', '/api/v1/admin/audit-events/search', { occurred_from: today, occurred_to: today }],
    ['GET', '/api/v1/admin/data-requests'],
    ['POST', `/api/v1/admin/data-requests/${id}/approve`, { stage: 'second' }],
  ];
  for (const [method, path, body] of calls) {
    await test.step(`${method} ${path}`, async () => {
      const { status, text } = await apiResponse(page, method, path, body);
      expect({ status, code: (JSON.parse(text) as { code?: string }).code }).toEqual({
        status: 403,
        code: 'forbidden',
      });
    });
  }

  await test.step('kurumun dışındaki hesap temsilci davet edemez (404: üyelik bilgisi sızmaz)', async () => {
    const { items } = await api<UniversityList>(page, 'GET', '/api/v1/universities?limit=1');
    const { status } = await apiResponse(
      page,
      'POST',
      `/api/v1/orgs/${items[0]!.org_id}/invitations`,
      { email: accountEmail('university', 'yetkisiz'), role: 'university_rep' },
    );
    expect(status).toBe(404);
  });

  const main = page.getByRole('main');
  const results = (name: string) => main.getByRole('region', { name, exact: true });

  await test.step('okuma yapan sayfalar yalnız "erişimin yok" der', async () => {
    await page.goto(ADMIN_PATHS.home);
    await expect(main.getByText(tr.admin.home.noSections, { exact: true })).toBeVisible();
    await expect(main.getByRole('region').or(main.getByRole('link'))).toHaveCount(0);
    for (const path of [
      ADMIN_PATHS.universities,
      ADMIN_PATHS.user(self),
      ADMIN_PATHS.reports,
      ADMIN_PATHS.moderationActions,
      ADMIN_PATHS.dataRequests,
    ]) {
      await page.goto(path);
      await expect(
        main.getByRole('heading', { name: tr.admin.forbidden.title, exact: true }),
        path,
      ).toBeVisible();
      await expect(main.getByRole('form').or(main.getByRole('listitem')), path).toHaveCount(0);
    }
  });

  await test.step('arama sayfaları sonuç vermez: Go aramayı reddeder', async () => {
    for (const [path, search] of [
      [ADMIN_PATHS.users, tr.admin.users.search],
      [ADMIN_PATHS.audit, tr.admin.audit.search],
    ] as const) {
      await page.goto(path);
      await main.getByRole('button', { name: search.submit, exact: true }).click();
      await expect(main.getByText(tr.errors.forbidden, { exact: true }), path).toBeVisible();
      await expect(results(search.results), path).toHaveCount(0);
    }
  });

  await test.step('menüde yönetim bölümü yok', async () => {
    const nav = page.getByRole('navigation', { name: tr.panel.nav });
    for (const item of ['users', 'moderation', 'orgs', 'dataRequests', 'audit'] as const) {
      await expect(nav.getByRole('link', { name: tr.admin.nav.items[item] })).toHaveCount(0);
    }
  });
});
