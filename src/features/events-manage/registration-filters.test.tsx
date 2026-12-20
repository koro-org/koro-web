// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ListEventRegistrationsStatusItem } from '@/lib/api/generated/model';
import { ApiError } from '@/lib/api/server';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

import type { RegistrationCounts } from './server/registration-counts';

/**
 * Kayıt listesinin durum süzgeci (WEB-177, `kulup-katilim`): iş bekleyen durumlar sayılarıyla öne, ötekiler ayrı
 * seçimde. Sayım okuması taklit; satırlar sunucuda kalır, burada hiçbir kişi yok.
 */
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace?: string) =>
    createTranslator({ locale: 'tr', messages: tr, namespace: namespace as never }),
}));

const fetchMine = vi.fn();
vi.mock('@/features/me/server/fetch', () => ({
  fetchMine: (...args: unknown[]) => fetchMine(...args),
}));

const { loadRegistrationCounts } = await import('./server/registration-counts');
const { RegistrationFilters } = await import('./components/registration-filters');

const EVENT = '0190a000-0000-7000-8000-00000000e001';
const PATH = `/kulup/x/etkinlikler/${EVENT}/kayitlar`;
const STATUSES = Object.values(ListEventRegistrationsStatusItem);
const rows = (n: number) => Array.from({ length: n }, () => ({}));

async function draw(counts: RegistrationCounts, current?: (typeof STATUSES)[number]) {
  const ui = await RegistrationFilters({ path: PATH, current, statuses: STATUSES, counts });
  return renderWithProviders(ui as ReactElement);
}

const tabs = () => screen.getByRole('navigation', { name: 'Duruma göre' });
const others = () => screen.getByRole('navigation', { name: 'Diğer durumlara göre' });

describe('loadRegistrationCounts', () => {
  beforeEach(() => fetchMine.mockReset());

  it('her sayı listenin kendisiyle, aynı süzgeçle okunur; sınırdan fazlası "more"', async () => {
    fetchMine.mockImplementation(async (path: string) => {
      const status = new URL(path, 'http://x').searchParams.get('status');
      if (status === 'pending') return { items: rows(3) };
      if (status === 'waitlisted') return { items: [] };
      return { items: rows(100), next_cursor: 'c2' };
    });
    expect(await loadRegistrationCounts(EVENT)).toEqual({
      all: { count: 100, more: true },
      pending: { count: 3, more: false },
      waitlisted: { count: 0, more: false },
    });
    const urls = fetchMine.mock.calls.map((c) => new URL(String(c[0]), 'http://x'));
    expect(urls.map((u) => u.pathname)).toEqual(
      Array(3).fill(`/api/v1/events/${EVENT}/registrations`),
    );
    expect(urls.map((u) => u.searchParams.getAll('status'))).toEqual([
      [],
      ['pending'],
      ['waitlisted'],
    ]);
    expect(urls.every((u) => u.searchParams.get('limit') === '100')).toBe(true);
  });

  it('okunamayan sayı null; öteki sayılar etkilenmez', async () => {
    fetchMine.mockImplementation(async (url: unknown) => {
      const path = String(url);
      if (path.includes('status=waitlisted')) throw new ApiError(503, null);
      return { items: rows(1) };
    });
    const counts = await loadRegistrationCounts(EVENT);
    expect(counts.waitlisted).toBeNull();
    expect(counts.pending).toEqual({ count: 1, more: false });
  });
});

describe('RegistrationFilters', () => {
  it('sekmede Tümü, Onay bekliyor ve Bekleme listesi sayılarıyla; sıfır da yazılır, 100’den fazlası “100+”', async () => {
    await draw({
      all: { count: 100, more: true },
      pending: { count: 0, more: false },
      waitlisted: { count: 2, more: false },
    });
    const links = within(tabs()).getAllByRole('link');
    expect(links.map((a) => a.textContent)).toEqual([
      'Tümü (100+)',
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
    const { container } = await draw({ all: null, pending: null, waitlisted: null });
    // Okunamayan sayı etikete girmez.
    expect(within(tabs()).getByRole('link', { name: 'Onay bekliyor' })).toBeTruthy();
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
    const { container } = await draw(
      {
        all: { count: 5, more: false },
        pending: { count: 1, more: false },
        waitlisted: { count: 0, more: false },
      },
      'cancelled',
    );
    expect(container.querySelector('details')!.open).toBe(true);
    expect(screen.getByText('Diğer durumlar: İptal edildi')).toBeTruthy();
    expect(within(tabs()).queryByRole('link', { current: 'page' })).toBeNull();
    expect(
      within(others()).getByRole('link', { name: 'İptal edildi' }).getAttribute('aria-current'),
    ).toBe('page');
  });

  it('bekleyen seçiliyse sekmesi seçili, açılır kapalı', async () => {
    const { container } = await draw(
      {
        all: { count: 5, more: false },
        pending: { count: 2, more: false },
        waitlisted: { count: 0, more: false },
      },
      'pending',
    );
    expect(within(tabs()).getByRole('link', { current: 'page' }).textContent).toBe(
      'Onay bekliyor (2)',
    );
    expect(container.querySelector('details')!.open).toBe(false);
  });
});
