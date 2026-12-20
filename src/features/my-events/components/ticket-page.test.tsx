// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

import {
  getGetMyTicketMockHandler,
  getGetMyTicketResponseMock,
} from '@/lib/api/generated/endpoints/events/events.msw';
import type { EventDTO, RegistrationSelfDTO } from '@/lib/api/generated/model';
import tr from '@/messages/tr.json';
import { publicEvent } from '@/test/fixtures/public';
import { server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace?: string) =>
    createTranslator({ locale: 'tr', messages: tr, namespace: namespace as never }),
  getFormatter: async () => createFormatter({ locale: 'tr', timeZone: 'Europe/Istanbul' }),
  getLocale: async () => 'tr',
}));

const { TicketPage } = await import('./ticket-page');

const D = tr.tickets.detail;
const REG = '0192f0a4-2222-7000-8000-000000000002';
const EVENT = '0192f0a4-7b1c-7d2e-8f3a-123456789abc';
const NOW = Date.parse('2026-12-20T09:00:00Z');

function registration(over: Partial<RegistrationSelfDTO> = {}): RegistrationSelfDTO {
  return {
    registration_id: REG,
    status: 'confirmed',
    ticket_available: true,
    waitlist_position: null,
    created_at: '2026-12-01T09:00:00Z',
    event: {
      event_id: EVENT,
      slug: 'yilbasi-konseri',
      title: 'Yılbaşı konseri',
      status: 'published',
      // İstanbul'da 31 Aralık 23:30 – 1 Ocak 01:15.
      starts_at: '2026-12-31T20:30:00Z',
      ends_at: '2026-12-31T22:15:00Z',
      display_timezone: 'Europe/Istanbul',
      location_name: 'Konferans Salonu',
    },
    ...over,
  };
}

const detail = (over: Partial<EventDTO> = {}) =>
  publicEvent({
    event_id: EVENT,
    format: 'in_person',
    location_name: 'Konferans Salonu',
    address: 'Kampüs Cad. 1',
    city: 'Ankara',
    online_url: undefined,
    cancel_deadline_at: undefined,
    starts_at: '2026-12-31T20:30:00Z',
    ...over,
  });

async function renderTicket(props: Partial<Parameters<typeof TicketPage>[0]> = {}) {
  server.use(getGetMyTicketMockHandler(getGetMyTicketResponseMock({ manual_code: '7KQ2M9TX' })));
  const ui = await TicketPage({
    registration: registration(),
    form: null,
    holder: 'Ada Yılmaz',
    now: NOW,
    ...props,
  });
  return renderWithProviders(ui as ReactElement);
}

const ticket = () => screen.getByRole('group', { name: D.ticketLabel });

/** Bilet sayfasındaki UX bulguları (koro-ux R-008 K01, K06, K07, K08; WEB-175). */
describe('TicketPage (WEB-175)', () => {
  it('K07: gece yarısını geçen etkinlikte bilet iki günü de yazar', async () => {
    await renderTicket({ event: detail() });
    expect(within(ticket()).getByText('Per 31 Ara – Cum 1 Oca')).toBeTruthy();
    expect(within(ticket()).getByText('23:30–01:15')).toBeTruthy();
  });

  it('aynı gün biten etkinlikte tek gün', async () => {
    await renderTicket({
      registration: registration({
        event: {
          ...registration().event,
          starts_at: '2026-12-31T15:00:00Z',
          ends_at: '2026-12-31T17:00:00Z',
        },
      }),
    });
    expect(within(ticket()).getByText('Per 31 Ara')).toBeTruthy();
    expect(within(ticket()).getByText('18:00–20:00')).toBeTruthy();
  });

  it('K08: harita hedefi salon + adres + şehir; aynı adlı iki salon ayrışır', async () => {
    await renderTicket({ event: detail() });
    const map = screen.getByRole('link', { name: /Konum/ });
    expect(decodeURIComponent(map.getAttribute('href')!)).toBe(
      'https://www.google.com/maps/search/Konferans Salonu, Kampüs Cad. 1, Ankara',
    );
    const ics = decodeURIComponent(
      screen.getByRole('link', { name: D.addToCalendar }).getAttribute('href')!,
    );
    expect(ics).toContain('LOCATION:Konferans Salonu\\, Kampüs Cad. 1\\, Ankara');
  });

  it('K08: adres bilinmiyorsa salon adı harita hedefi olmaz, etkinlik sayfasına dönülür', async () => {
    await renderTicket({ event: null });
    expect(screen.queryByRole('link', { name: /Konum/ })).toBeNull();
    expect(screen.getByRole('link', { name: D.eventPage }).getAttribute('href')).toBe(
      `/etkinliklerim/etkinlik/${EVENT}-yilbasi-konseri`,
    );
  });

  it('K01: onaylı katılımcıya çevrim içi etkinlikte "Çevrim içi katıl"; yer ve harita yok', async () => {
    await renderTicket({
      event: detail({
        format: 'online',
        online_url: 'https://meet.example/yilbasi',
        address: undefined,
        city: undefined,
      }),
    });
    const join = screen.getByRole('link', { name: /Çevrim içi katıl/ });
    expect(join.getAttribute('href')).toBe('https://meet.example/yilbasi');
    expect(join.getAttribute('target')).toBe('_blank');
    expect(within(ticket()).queryByText('Konferans Salonu')).toBeNull();
    expect(screen.queryByRole('link', { name: /Konum/ })).toBeNull();
  });

  it('K06: onay bekleyen kayıtta "Onay talebini geri çek"; koltuk devri sözü yok', async () => {
    await renderTicket({
      registration: registration({ status: 'pending', ticket_available: false }),
      event: detail(),
    });
    const user = userEvent.setup();
    await user.click(screen.getByText(D.registration));
    await user.click(screen.getByRole('button', { name: tr.registration.withdraw }));
    const dialog = await screen.findByRole('alertdialog', { name: tr.registration.withdrawTitle });
    expect(dialog.textContent).not.toContain('bekleme listesindeki ilk kişiye');
  });

  it('K06: kulübün son iptal anı pencerede; süre geçince onaylı kayıtta iptal yok', async () => {
    await renderTicket({ event: detail({ cancel_deadline_at: '2026-12-21T15:00:00Z' }) });
    const user = userEvent.setup();
    await user.click(screen.getByText(D.registration));
    await user.click(screen.getByRole('button', { name: 'Kaydı iptal et' }));
    const dialog = await screen.findByRole('alertdialog', { name: tr.registration.cancelTitle });
    expect(dialog.textContent).toContain('Son iptal: yarın 18:00.');
  });

  it('K06: son iptal anı geçtiyse onaylı kayıtta "Kaydı iptal et" görünmez', async () => {
    await renderTicket({
      event: detail({ cancel_deadline_at: '2026-12-20T08:00:00Z' }),
    });
    expect(screen.queryByRole('button', { name: 'Kaydı iptal et' })).toBeNull();
  });
});
