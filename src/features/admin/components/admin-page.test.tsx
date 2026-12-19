// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { ADMIN_PATHS } from '@/lib/routes';
import en from '@/messages/en.json';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

import { AdminFormCard, AdminPage, AdminSearchField } from './admin-page';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

it.each(['tr', 'en'] as const)(
  'oluşturma sayfasında başlık, açıklama ve dönüş bağlantısı korunur (%s)',
  (locale) => {
    const t = (locale === 'tr' ? tr : en).admin.orgs.newClub;
    renderWithProviders(
      <AdminPage title={t.title} intro={t.intro} back={{ href: ADMIN_PATHS.orgs, label: t.back }}>
        <AdminFormCard>
          <button type="submit">{t.submit}</button>
        </AdminFormCard>
      </AdminPage>,
      { locale },
    );
    const main = screen.getByRole('main');
    expect(main.id).toBe('main');
    expect(within(main).getByRole('heading', { level: 1 }).textContent).toBe(t.title);
    expect(within(main).getByText(t.intro)).toBeTruthy();
    expect(within(main).getByRole('link', { name: t.back }).getAttribute('href')).toBe(
      ADMIN_PATHS.orgs,
    );
    expect(within(main).getByRole('button', { name: t.submit })).toBeTruthy();
  },
);

it('kaynak sayısı sıfır da olsa görünür ve erişilebilir başlık aynı kalır', () => {
  const title = tr.admin.ingest.sources.title;
  renderWithProviders(
    <AdminPage wide title={title} count={0}>
      <p>{tr.admin.ingest.all}</p>
    </AdminPage>,
  );
  expect(screen.getByRole('heading', { level: 1, name: title })).toBeTruthy();
  expect(screen.getByText('0')).toBeTruthy();
});

it('arama alanı listeye özgü etiketi, uzunluk sınırını ve seçili filtreleri korur', () => {
  const t = tr.admin.orgs;
  renderWithProviders(
    <AdminPage title={t.title}>
      <form method="get" role="search" aria-label={t.searchLabel}>
        <input type="hidden" name="tur" value="club" />
        <AdminSearchField name="ara" id="admin-org-q" label={t.q} value="Robotik" maxLength={50} />
      </form>
    </AdminPage>,
  );
  const field = screen.getByRole<HTMLInputElement>('searchbox', { name: t.q });
  expect(field.maxLength).toBe(50);
  expect(Object.fromEntries(new FormData(field.form!))).toEqual({ tur: 'club', ara: 'Robotik' });
});
