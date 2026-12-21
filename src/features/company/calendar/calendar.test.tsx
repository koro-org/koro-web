// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import {
  getBrowseOfferingsMockHandler,
  getBrowseOfferingsResponseMock,
} from '@/lib/api/generated/endpoints/catalog/catalog.msw';
import {
  getGetClubMockHandler,
  getGetClubResponseMock,
} from '@/lib/api/generated/endpoints/directory/directory.msw';
import type { InquiryAccess } from '@/features/club-inquiries/model';
import type { TrackingSummary } from '@/features/company/pipeline/tracking';
import {
  getGetEventMockHandler,
  getGetEventResponseMock,
} from '@/lib/api/generated/endpoints/events/events.msw';
import tr from '@/messages/tr.json';
import { server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { CompanyCalendar } from './components/company-calendar';
import { calendarWindow, type CalendarEvent } from './model';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const T = tr.company.calendar;
const ORG = '0192f0a4-1111-7000-8000-000000000001';
const CLUB = '0192f0a4-2222-7000-8000-000000000001';
const TODAY = '2026-12-21';

function event(n: number, over: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    id: `0192f0a4-3333-7000-8000-00000000000${n}`,
    slug: `etkinlik-${n}`,
    title: `Etkinlik ${n}`,
    startsAt: `2026-12-15T0${n}:00:00Z`,
    endsAt: `2026-12-15T1${n}:00:00Z`,
    day: '2026-12-15',
    category: 'career',
    format: 'in_person',
    city: 'İstanbul',
    status: 'published',
    host: {
      orgId: CLUB,
      kind: 'club',
      name: 'Robotik Kulübü',
      slug: 'robotik',
      university: 'Boğaziçi',
    },
    sponsored: false,
    hasOpenOfferings: true,
    ...over,
  };
}

const EVENTS = [1, 2, 3, 4].map((n) => event(n));

function renderCalendar({
  admin = true,
  events = EVENTS,
  selectedId,
  tracking = {},
  targetable = true,
  claimed = false,
  inquiries,
}: {
  admin?: boolean;
  events?: CalendarEvent[];
  selectedId?: string;
  tracking?: Record<string, TrackingSummary>;
  /** Panelin `getEvent` okumasının `targetable`'ı (duyuru kısayolu). */
  targetable?: boolean;
  claimed?: boolean;
  /** Kurumlar arası yazışma açıksa (WEB-189). */
  inquiries?: InquiryAccess;
} = {}) {
  const window = calendarWindow('ay', '2026-12-01', TODAY);
  server.use(
    getGetClubMockHandler(
      getGetClubResponseMock({
        club_id: CLUB,
        claim_status: claimed ? 'claimed' : 'unclaimed',
        social_links: { instagram: 'https://instagram.com/robotik' },
        university: {
          university_id: CLUB,
          org_id: CLUB,
          name: 'Boğaziçi Üniversitesi',
          city: 'İstanbul',
        },
      }),
    ),
    getBrowseOfferingsMockHandler({
      items: [getBrowseOfferingsResponseMock().items[0]!].map((o) => ({
        ...o,
        title: 'Stant paketi',
        unit_price_amount: 150000,
        currency: 'TRY',
        vat_rate_bp: 2000,
      })),
      next_cursor: undefined,
    }),
    getGetEventMockHandler(() =>
      getGetEventResponseMock({
        summary: 'Kariyer söyleşisi',
        location_name: 'Albert Long Hall',
        targetable,
      }),
    ),
  );
  return renderWithProviders(
    <>
      <h2 id="donem">Aralık 2026</h2>
      <CompanyCalendar
        orgId={ORG}
        view="ay"
        days={window.days}
        period={window.period}
        today={TODAY}
        events={events}
        tracking={tracking}
        {...(selectedId ? { selectedId } : {})}
        admin={admin}
        {...(inquiries ? { inquiries } : {})}
        pathname={`/sirket/${ORG}/etkinlikler`}
        query={{ tarih: '2026-12' }}
        labelledBy="donem"
      />
    </>,
  );
}

describe('şirket takvimi (WEB-186)', () => {
  it('ay ızgarası: dönem başlığıyla adlı, günde en çok 3 etkinlik + "+N daha", bugün işaretli', () => {
    renderCalendar();
    const grid = screen.getByRole('grid', { name: 'Aralık 2026' });
    const cell = grid.querySelector<HTMLElement>('td[data-day="2026-12-15"]')!;
    expect(within(cell).getAllByRole('link')).toHaveLength(3);
    expect(within(cell).getByRole('button', { name: /^\+1 daha: 15 Aralık/ })).toBeTruthy();
    expect(grid.querySelector('td[data-day="2026-12-21"]')?.getAttribute('aria-current')).toBe(
      'date',
    );
    // Bağlantı JS'siz de paneli açar (`?secili=`).
    expect(within(cell).getAllByRole('link')[0]!.getAttribute('href')).toContain(
      `secili=${EVENTS[0]!.id}`,
    );
  });

  it('izlenen etkinlik (WEB-187): çipte aşama işareti, ekran okuyucuya aşamanın adı', () => {
    renderCalendar({
      tracking: { [EVENTS[0]!.id]: { itemId: EVENTS[0]!.id, stage: 'negotiating' } },
    });
    const cell = screen.getByRole('grid').querySelector<HTMLElement>('td[data-day="2026-12-15"]')!;
    expect(
      within(cell).getByRole('link', { name: /Etkinlik 1.*İzleniyor: Görüşülüyor/ }),
    ).toBeTruthy();
    expect(within(cell).getByRole('link', { name: /Etkinlik 2/ }).textContent).not.toContain(
      'İzleniyor',
    );
  });

  it('klavye: ızgarada tek sekme durağı (bugün), oklar gün ve hafta gezer, Enter ilk etkinliğe geçer', async () => {
    const user = userEvent.setup();
    renderCalendar();
    const grid = screen.getByRole('grid');
    const today = grid.querySelector<HTMLElement>('td[data-day="2026-12-21"]')!;
    expect(today.tabIndex).toBe(0);
    expect(grid.querySelectorAll('td[tabindex="0"]')).toHaveLength(1);
    today.focus();
    await user.keyboard('{ArrowUp}');
    const monday = grid.querySelector<HTMLElement>('td[data-day="2026-12-14"]')!;
    expect(document.activeElement).toBe(monday);
    await user.keyboard('{ArrowRight}');
    const cell = grid.querySelector<HTMLElement>('td[data-day="2026-12-15"]')!;
    expect(document.activeElement).toBe(cell);
    expect(cell.tabIndex).toBe(0);
    await user.keyboard('{Enter}');
    expect(document.activeElement).toBe(within(cell).getAllByRole('link')[0]);
  });

  it('etkinliğe basınca yan panel: özet, kulüp (üniversite, sahiplenme, bağlantılar), yöneticiye paketler, duyuru', async () => {
    const user = userEvent.setup();
    renderCalendar();
    const grid = screen.getByRole('grid');
    await user.click(within(grid).getByRole('link', { name: /Etkinlik 1/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Etkinlik 1' });
    expect(window.location.search).toContain(`secili=${EVENTS[0]!.id}`);
    expect(await within(dialog).findByText('Boğaziçi Üniversitesi')).toBeTruthy();
    expect(within(dialog).getByText(T.panel.unclaimed)).toBeTruthy();
    expect(within(dialog).getByRole('heading', { name: T.panel.sponsorship })).toBeTruthy();
    expect(await within(dialog).findByRole('link', { name: 'Stant paketi' })).toBeTruthy();
    expect(await within(dialog).findByRole('link', { name: T.panel.audienceAction })).toBeTruthy();
    // Takvim yanıtında olmayan özet ve mekân panelin `getEvent` okumasından (WEB-188).
    expect(within(dialog).getByText('Kariyer söyleşisi')).toBeTruthy();
    expect(within(dialog).getByText('Albert Long Hall, İstanbul')).toBeTruthy();
    // Sponsor değil: "siparişin var" bağlantısı yok.
    expect(within(dialog).queryByRole('link', { name: T.panel.ordered })).toBeNull();
    // İzleme bloğu (WEB-187): kayıt yok → "İzlemeye al".
    expect(
      within(dialog).getByRole('heading', { name: tr.company.pipeline.tracking.title }),
    ).toBeTruthy();
    expect(
      within(dialog).getByRole('button', { name: tr.company.pipeline.tracking.start }),
    ).toBeTruthy();
    // Alt çubuktaki Kapat (başlıktaki X de "Kapat" adlı; ilk odak alttakinde).
    const close = within(dialog).getAllByRole('button', { name: tr.koro.panelSayfa.close });
    await user.click(close.at(-1)!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(window.location.search).not.toContain('secili=');
  });

  it('işe alım rolünde Sponsorluk bloğu yok; hedeflenemeyen etkinlikte duyuru kısayolu yok', async () => {
    let browsed = false;
    renderCalendar({
      admin: false,
      targetable: false,
      events: [event(1, { sponsored: undefined, hasOpenOfferings: undefined } as never)],
    });
    server.use(
      http.get('*/api/v1/offerings', () => {
        browsed = true;
        return HttpResponse.json({ items: [] });
      }),
    );
    const user = userEvent.setup();
    await user.click(within(screen.getByRole('grid')).getByRole('link', { name: /Etkinlik 1/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Etkinlik 1' });
    expect(await within(dialog).findByText('Boğaziçi Üniversitesi')).toBeTruthy();
    expect(await within(dialog).findByText('Kariyer söyleşisi')).toBeTruthy();
    expect(within(dialog).queryByRole('heading', { name: T.panel.sponsorship })).toBeNull();
    expect(within(dialog).queryByRole('link', { name: T.panel.audienceAction })).toBeNull();
    expect(browsed).toBe(false);
  });

  it('işaretler (WEB-188): sponsor çipte el sıkışma, kartta "Sponsorsun", "Paket var", aşama ve gecikmiş adım', () => {
    renderCalendar({
      events: [
        event(1, { sponsored: true, hasOpenOfferings: true }),
        event(2, { hasOpenOfferings: false }),
      ],
      tracking: {
        [EVENTS[1]!.id]: { itemId: EVENTS[1]!.id, stage: 'contacted', overdue: true },
      },
    });
    const cell = screen.getByRole('grid').querySelector<HTMLElement>('td[data-day="2026-12-15"]')!;
    expect(within(cell).getByRole('link', { name: /Etkinlik 1.*Sponsorsun/ })).toBeTruthy();
    expect(
      within(cell).getByRole('link', { name: /Etkinlik 2.*İzleniyor: Talep iletildi/ }),
    ).toBeTruthy();
    // Dar ekranın gün listesi (aynı DOM'da): kart çipleri.
    const [first, second] = screen.getAllByRole('article');
    expect(within(first!).getByText(T.marks.sponsored)).toBeTruthy();
    expect(within(first!).getByText(T.marks.offerings)).toBeTruthy();
    expect(within(first!).getByText('Robotik Kulübü · Boğaziçi · İstanbul')).toBeTruthy();
    expect(within(second!).queryByText(T.marks.offerings)).toBeNull();
    expect(within(second!).getByText(tr.company.pipeline.stages.contacted)).toBeTruthy();
    expect(within(second!).getByText(tr.company.pipeline.overdueStep)).toBeTruthy();
  });

  it('Sponsorluk bloğu takvim işaretinden: sponsorsa sipariş bağlantısı, paket yoksa paketler okunmaz', async () => {
    let browsed = false;
    renderCalendar({ events: [event(1, { sponsored: true, hasOpenOfferings: false })] });
    server.use(
      http.get('*/api/v1/offerings', () => {
        browsed = true;
        return HttpResponse.json({ items: [] });
      }),
    );
    const user = userEvent.setup();
    await user.click(within(screen.getByRole('grid')).getByRole('link', { name: /Etkinlik 1/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Etkinlik 1' });
    expect(within(dialog).getByRole('link', { name: T.panel.ordered }).getAttribute('href')).toBe(
      `/sirket/${ORG}/siparisler?etkinlik=${EVENTS[0]!.id}`,
    );
    expect(within(dialog).getByText(T.panel.noOfferings)).toBeTruthy();
    expect(browsed).toBe(false);
  });

  it('Kulübe yaz (WEB-189): kapalıyken yok; açıkken sahiplenilmiş kulüpte düğme, sahipsizde nedeni', async () => {
    const I = tr.clubInquiries.write;
    let asked = 0;
    const listen = () =>
      server.use(
        http.get('*/club-inquiries', () => {
          asked += 1;
          return HttpResponse.json({ items: [] });
        }),
      );
    const closed = renderCalendar({ selectedId: EVENTS[0]!.id, claimed: true });
    listen();
    expect(await screen.findByText('Boğaziçi Üniversitesi')).toBeTruthy();
    expect(screen.queryByRole('button', { name: I.action.club })).toBeNull();
    expect(asked).toBe(0);
    closed.unmount();

    const open = renderCalendar({
      selectedId: EVENTS[0]!.id,
      claimed: true,
      inquiries: 'ready',
    });
    listen();
    expect(await screen.findByRole('button', { name: I.action.club })).toBeTruthy();
    open.unmount();

    renderCalendar({ selectedId: EVENTS[0]!.id, inquiries: 'ready' });
    expect(await screen.findByText(I.unmanaged.club)).toBeTruthy();
    expect(screen.queryByText(T.panel.unclaimed)).toBeNull();
    expect(screen.queryByRole('button', { name: I.action.club })).toBeNull();
  });

  it('adresteki seçim paneli açık getirir', async () => {
    renderCalendar({ selectedId: EVENTS[1]!.id });
    expect(await screen.findByRole('dialog', { name: 'Etkinlik 2' })).toBeTruthy();
  });
});
