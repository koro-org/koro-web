// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

import {
  getGetMyRegistrationResponseMock,
  getListMyStaffEventsResponseMock,
} from '@/lib/api/generated/endpoints/events/events.msw';
import type { RegistrationSelfDTO, StaffEventDTO } from '@/lib/api/generated/model';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

/** Biletler: görevler ve kişisel biletler ayrı, görev devamına bağlantı (WEB-176, K11). */
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  getFormatter: async () => createFormatter({ locale: 'tr', timeZone: 'Europe/Istanbul' }),
  getTranslations: async (namespace?: string) =>
    createTranslator({ locale: 'tr', messages: tr, namespace: namespace as never }),
}));

const { RegistrationList } = await import('./registration-list');

const CLUB = '0190a000-0000-7000-8000-0000000000c1';
const EVENT = '0190a000-0000-7000-8000-00000000e001';
const REG = '0190a000-0000-7000-8000-0000000000r1';

function staffRow(over: Partial<StaffEventDTO> = {}): StaffEventDTO {
  const base = getListMyStaffEventsResponseMock().items[0]!;
  return {
    ...base,
    event_id: EVENT,
    slug: 'kapi-deneme',
    title: 'Kariyer Söyleşisi',
    starts_at: '2026-12-27T15:00:00Z',
    display_timezone: 'Europe/Istanbul',
    location_name: 'Salon A',
    checkin_enabled: true,
    door_access: 'scanner',
    staff_role: 'scanner',
    org: { org_id: CLUB, kind: 'club', name: 'Örnek Kulübü', slug: 'ornek' },
    ...over,
  };
}

function ticket(): RegistrationSelfDTO {
  const base = getGetMyRegistrationResponseMock();
  return {
    ...base,
    registration_id: REG,
    status: 'confirmed',
    event: {
      ...base.event,
      event_id: EVENT,
      title: 'Kariyer Söyleşisi',
      starts_at: '2026-12-27T15:00:00Z',
      status: 'published',
      display_timezone: 'Europe/Istanbul',
    },
  };
}

describe('Biletler: görevler ve biletler (K11)', () => {
  it('aynı etkinlikte görevli ve katılımcı: kapı ve bilet ayrı listelerde, ayrı hedefler', async () => {
    renderWithProviders(await RegistrationList({ items: [ticket()], staff: [staffRow()] }));
    const duties = screen.getByRole('region', { name: 'Görevlerim' });
    const own = screen.getByRole('region', { name: 'Biletlerim' });
    expect(
      within(duties)
        .getByRole('link', { name: 'Kariyer Söyleşisi, Kapıda görev yap' })
        .getAttribute('href'),
    ).toBe(`/kulup/${CLUB}/etkinlikler/${EVENT}/kapi`);
    expect(within(own).getByRole('link', { name: 'Kariyer Söyleşisi' }).getAttribute('href')).toBe(
      `/biletler/${REG}`,
    );
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(2);
    expect(screen.queryByRole('link', { name: 'Tüm görevlerimi gör' })).toBeNull();
  });

  it('görevler ilk sayfaya sığmadı, kişisel bilet yok: "Tüm görevlerimi gör" görevli sayfasına', async () => {
    const staff = Array.from({ length: 10 }, (_, i) =>
      staffRow({ event_id: `${EVENT.slice(0, -2)}${String(i).padStart(2, '0')}` }),
    );
    renderWithProviders(await RegistrationList({ items: [], staff, staffMore: true }));
    expect(screen.getByRole('link', { name: 'Tüm görevlerimi gör' }).getAttribute('href')).toBe(
      '/etkinliklerim/gorevli',
    );
    expect(screen.queryByRole('region', { name: 'Biletlerim' })).toBeNull();
  });

  it('giriş kontrolü kapalı kulüp etkinliği de kapı ekranına gider (neden orada yazar)', async () => {
    renderWithProviders(
      await RegistrationList({ items: [], staff: [staffRow({ checkin_enabled: false })] }),
    );
    expect(
      screen
        .getByRole('link', { name: 'Kariyer Söyleşisi, Kapıda görev yap' })
        .getAttribute('href'),
    ).toBe(`/kulup/${CLUB}/etkinlikler/${EVENT}/kapi`);
  });

  it('görev yoksa tek liste, başlıksız (tasarım B17)', async () => {
    renderWithProviders(await RegistrationList({ items: [ticket()] }));
    expect(screen.queryByRole('region')).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Kariyer Söyleşisi' })).toBeTruthy();
  });
});
