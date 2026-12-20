// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

import {
  ListEventRegistrationsStatusItem,
  type RegistrationStatusCountsDTO,
} from '@/lib/api/generated/model';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

/**
 * Kayıt listesinin durum süzgeci (WEB-177, `kulup-katilim`): iş bekleyen durumlar sayılarıyla öne, ötekiler ayrı
 * seçimde. Sayılar listenin `status_counts`'u (BE-284 → WEB-190): ek okuma yok, burada hiçbir kişi yok.
 */
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace?: string) =>
    createTranslator({ locale: 'tr', messages: tr, namespace: namespace as never }),
}));

const { RegistrationFilters } = await import('./components/registration-filters');

const EVENT = '0190a000-0000-7000-8000-00000000e001';
const PATH = `/kulup/x/etkinlikler/${EVENT}/kayitlar`;
const STATUSES = Object.values(ListEventRegistrationsStatusItem);
const ZERO: RegistrationStatusCountsDTO = {
  total: 0,
  pending: 0,
  confirmed: 0,
  waitlisted: 0,
  rejected: 0,
  cancelled: 0,
  checked_in: 0,
  no_show: 0,
  expired: 0,
  withdrawn: 0,
};
const counts = (over: Partial<RegistrationStatusCountsDTO>) => ({ ...ZERO, ...over });

async function draw(counts: RegistrationStatusCountsDTO, current?: (typeof STATUSES)[number]) {
  const ui = await RegistrationFilters({ path: PATH, current, statuses: STATUSES, counts });
  return renderWithProviders(ui as ReactElement);
}

const tabs = () => screen.getByRole('navigation', { name: 'Duruma göre' });
const others = () => screen.getByRole('navigation', { name: 'Diğer durumlara göre' });

describe('RegistrationFilters', () => {
  it('sekmede Tümü (total), Onay bekliyor ve Bekleme listesi sayılarıyla; sıfır da yazılır, 100’ü aşan sayı tam', async () => {
    await draw(counts({ total: 1234, confirmed: 1232, waitlisted: 2 }));
    const links = within(tabs()).getAllByRole('link');
    expect(links.map((a) => a.textContent)).toEqual([
      'Tümü (1.234)',
      'Onay bekliyor (0)',
      'Bekleme listesi (2)',
    ]);
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      PATH,
      `${PATH}?durum=pending`,
      `${PATH}?durum=waitlisted`,
    ]);
    expect(links[0]!.getAttribute('aria-current')).toBe('page');
  });

  it('öteki durumlar ayrı, kapalı açılırda (yerel özet: klavyeyle odaklanır); her durum bağlantı', async () => {
    const { container } = await draw(ZERO);
    expect(within(tabs()).getByRole('link', { name: 'Onay bekliyor (0)' })).toBeTruthy();
    const details = container.querySelector('details')!;
    expect(details.open).toBe(false);
    const summary = screen.getByText('Diğer durumlar');
    expect(summary.tagName).toBe('SUMMARY');
    await userEvent.setup().click(summary);
    expect(details.open).toBe(true);
    expect(
      within(others())
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual([
      'Onaylandı',
      'Reddedildi',
      'İptal edildi',
      'Katıldı',
      'Katılmadı',
      'Süresi doldu',
      'Geri çekildi',
    ]);
    expect(within(tabs()).queryByRole('link', { name: /İptal edildi/ })).toBeNull();
  });

  it('seçili durum “diğer”lerdeyse açılır açık gelir, özet seçimi söyler, sekmelerin hiçbiri seçili değil', async () => {
    const { container } = await draw(counts({ total: 5, pending: 1, cancelled: 4 }), 'cancelled');
    expect(container.querySelector('details')!.open).toBe(true);
    expect(screen.getByText('Diğer durumlar: İptal edildi')).toBeTruthy();
    expect(within(tabs()).queryByRole('link', { current: 'page' })).toBeNull();
    expect(
      within(others()).getByRole('link', { name: 'İptal edildi' }).getAttribute('aria-current'),
    ).toBe('page');
  });

  it('bekleyen seçiliyse sekmesi seçili, açılır kapalı', async () => {
    const { container } = await draw(counts({ total: 5, pending: 2, confirmed: 3 }), 'pending');
    expect(within(tabs()).getByRole('link', { current: 'page' }).textContent).toBe(
      'Onay bekliyor (2)',
    );
    expect(container.querySelector('details')!.open).toBe(false);
  });
});
