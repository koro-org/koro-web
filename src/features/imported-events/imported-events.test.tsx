// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createFormatter, createTranslator } from 'next-intl';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import type { ImportedEventDTO } from '@/lib/api/generated/model';
import tr from '@/messages/tr.json';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { toImportedEventDetailView } from './detail';
import { importedQueryOf } from './filters';
import { formatImportedTime } from './time';
import {
  importedEventPath,
  safeSourceUrl,
  toImportedEventView,
  toImportedEventViews,
} from './view';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  getTranslations: async (arg?: string | { namespace?: string }) =>
    createTranslator({
      locale: 'tr',
      messages: tr,
      namespace: (typeof arg === 'string' ? arg : arg?.namespace) as never,
    }),
  getFormatter: async () => createFormatter({ locale: 'tr', timeZone: 'Europe/Istanbul' }),
}));

const { ImportedEventDetail } = await import('@/features/events/components/imported-event-detail');
const { RemovalRequest } = await import('./components/removal-request');
const { ClubSuggestions } = await import('./components/club-suggestions');
const { navigationMock } = await import('@/test/navigation-mock');

const T = tr.importedEvents;

const ID = '0190a000-0000-7000-8000-0000000092a1';
const ORG = '0190a000-0000-7000-8000-0000000092c1';

const DTO: ImportedEventDTO = {
  id: ID,
  kind: 'imported',
  label: 'Otomatik toplandı',
  ended: false,
  title: 'Robotik Atölyesi',
  starts_at: '2026-12-05T13:00:00Z',
  all_day: false,
  category: 'workshop',
  location_text: 'B-204',
  source_url: 'https://kulupler.ornek.edu.tr/etkinlik/1',
  source_host: 'kulupler.ornek.edu.tr',
  source_kind: 'web',
  source_handle: 'kulupler.ornek.edu.tr',
  first_seen_at: '2026-11-20T09:00:00Z',
  university_id: '0190a000-0000-7000-8000-0000000092u1',
  club: { id: ORG, name: 'Robotik Kulübü', slug: 'robotik' },
};

// Form açılınca iner (WEB-213): ilk açan test, modülün derlenmesini `findBy` süresinden harcamasın.
beforeAll(async () => {
  await import('./components/removal-form');
});

describe('görünüm (izin listesi)', () => {
  it('kaynak adresi yalnız http(s): javascript:, data: ve göreli adres bağlantı olmaz', () => {
    expect(safeSourceUrl('https://a.edu.tr/x')).toBe('https://a.edu.tr/x');
    expect(safeSourceUrl('http://a.edu.tr/')).toBe('http://a.edu.tr/');
    expect(safeSourceUrl('javascript:alert(1)')).toBeUndefined();
    expect(safeSourceUrl('data:text/html,x')).toBeUndefined();
    expect(safeSourceUrl('/goreli')).toBeUndefined();
    expect(safeSourceUrl(undefined)).toBeUndefined();
    expect(
      toImportedEventView({ ...DTO, source_url: 'javascript:alert(1)' })?.sourceUrl,
    ).toBeUndefined();
  });

  it('yalnız kind=imported; kulüp slug’ıyla, boş alanlar düşer', () => {
    expect(toImportedEventView(DTO)).toEqual({
      id: ID,
      title: 'Robotik Atölyesi',
      startsAt: DTO.starts_at,
      allDay: false,
      category: 'workshop',
      locationText: 'B-204',
      sourceUrl: DTO.source_url,
      sourceHost: DTO.source_host,
      sourceKind: 'web',
      sourceHandle: 'kulupler.ornek.edu.tr',
      club: { name: 'Robotik Kulübü', slug: 'robotik' },
    });
    expect(toImportedEventViews([DTO, { ...DTO, kind: 'event' as never }])).toHaveLength(1);
    expect(importedEventPath(ID)).toBe(`/etkinlikler/toplanan/${ID}`);
  });

  it('zaman: Türkiye saatinde; tüm gün ise saat yok; bitiş varsa aralık', () => {
    const format = createFormatter({ locale: 'tr' });
    expect(formatImportedTime(format, { startsAt: DTO.starts_at, allDay: false })).toBe(
      '5 Aralık 2026 16:00',
    );
    expect(formatImportedTime(format, { startsAt: '2026-12-04T21:00:00Z', allDay: true })).toBe(
      '5 Aralık 2026',
    );
    expect(
      formatImportedTime(format, {
        startsAt: DTO.starts_at,
        endsAt: '2026-12-05T15:00:00Z',
        allDay: false,
      }),
    ).toMatch(/16:00.*18:00/);
  });
});

describe('etkinlik keşfi süzgeci → toplanan etkinlik sorgusu', () => {
  it('yalnız üniversite ve tarih; bitiş günü dahil (Türkiye saati)', () => {
    expect(importedQueryOf({})).toEqual({});
    expect(
      importedQueryOf({ university_id: 'u', starts_from: '2026-12-01', starts_to: '2026-12-31' }),
    ).toEqual({
      university_id: 'u',
      from: '2026-12-01T00:00:00+03:00',
      to: '2027-01-01T00:00:00+03:00',
    });
  });

  it('arama, kategori, biçim, şehir, kulüp süzgecinde bölüm yok', () => {
    expect(importedQueryOf({ q: 'robot' })).toBeNull();
    expect(importedQueryOf({ category: 'talk' })).toBeNull();
    expect(importedQueryOf({ club: 'robotik' })).toBeNull();
  });
});

describe('ayrıntı (WEB-099 D şablonu, toplanan varyantı)', () => {
  it('eşleme: kaynak alan adından, kulüp sayfası yolu, Türkiye saati; "Kayıt ol" ve "otomatik toplandı" yok', () => {
    const view = toImportedEventDetailView(toImportedEventView(DTO)!);
    expect(view).toEqual({
      title: 'Robotik Atölyesi',
      startsAt: DTO.starts_at,
      allDay: false,
      timeZone: 'Europe/Istanbul',
      locationText: 'B-204',
      category: 'workshop',
      source: { kind: 'web', host: 'kulupler.ornek.edu.tr', url: DTO.source_url },
      club: { name: 'Robotik Kulübü', href: '/kulupler/robotik' },
    });
    renderWithProviders(
      <ImportedEventDetail event={view} report={<RemovalRequest importedEventId={ID} />} />,
    );
    const post = screen.getAllByRole('link', { name: new RegExp(tr.events.detail.viewPost) });
    expect(post[0]!.getAttribute('href')).toBe(DTO.source_url);
    expect(post[0]!.getAttribute('target')).toBe('_blank');
    expect(screen.queryByText(tr.registration.start)).toBeNull();
    expect(screen.queryByText(/Otomatik toplandı/)).toBeNull();
    expect(screen.getByRole('button', { name: T.removal.open })).toBeTruthy();
  });
});

describe('kaldırma isteği ("Bilgi hatalı mı? Bildir" diyaloğu; oturumsuz, yalnız gerekçe kodu)', () => {
  it('gerekçe seçilir, gövde yalnız {reason}, Idempotency-Key; 202 → "Kayıt gizlendi"', async () => {
    const seen: { body: unknown; key: string | null }[] = [];
    server.use(
      http.post(`*/api/v1/imported-events/${ID}/removal-requests`, async ({ request }) => {
        seen.push({ body: await request.json(), key: request.headers.get('idempotency-key') });
        return new HttpResponse(null, { status: 202 });
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(<RemovalRequest importedEventId={ID} />);
    await user.click(screen.getByRole('button', { name: T.removal.open }));
    const dialog = screen.getByRole('dialog', { name: T.removal.title });
    expect(await within(dialog).findAllByRole('radio')).toHaveLength(5);
    expect(within(dialog).queryByRole('textbox')).toBeNull();
    await user.click(within(dialog).getByRole('radio', { name: T.removal.reasons.incorrect }));
    await user.click(within(dialog).getByRole('button', { name: T.removal.submit }));
    expect(await within(dialog).findByText(T.removal.done)).toBeTruthy();
    expect(seen).toEqual([{ body: { reason: 'incorrect' }, key: expect.any(String) }]);
    await user.click(within(dialog).getAllByRole('button', { name: tr.ui.close })[0]!);
    expect(screen.getByRole('status').textContent).toBe(T.removal.done);
  });

  it('gerekçesiz gönderilmez; Go hatası metinle', async () => {
    server.use(
      problem('post', `/api/v1/imported-events/${ID}/removal-requests`, {
        code: 'ingest.not_found',
        status: 404,
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(<RemovalRequest importedEventId={ID} />);
    await user.click(screen.getByRole('button', { name: T.removal.open }));
    await user.click(await screen.findByRole('button', { name: T.removal.submit }));
    expect(screen.queryByText(T.removal.done)).toBeNull();
    await user.click(screen.getByRole('radio', { name: T.removal.reasons.cancelled }));
    await user.click(screen.getByRole('button', { name: T.removal.submit }));
    expect(await screen.findAllByText(tr.errors.ingest.not_found)).not.toHaveLength(0);
    expect(screen.queryByText(T.removal.done)).toBeNull();
  });
});

describe('kulüp paneli: etkinlik önerileri', () => {
  const first = {
    items: [{ ...DTO, evidence: '5 Aralık 16.00 Robotik Atölyesi, B-204' }],
  };

  it('kanıt alıntısı; taslağa çevir → etkinlik düzenleyicisi', async () => {
    server.use(
      http.post(`*/api/v1/orgs/${ORG}/imported-events/${ID}/promote`, () =>
        HttpResponse.json({ imported_event_id: ID, event_id: 'ev-1' }, { status: 201 }),
      ),
    );
    const user = userEvent.setup();
    renderWithProviders(<ClubSuggestions orgId={ORG} first={first} />);
    expect(screen.getByText('5 Aralık 16.00 Robotik Atölyesi, B-204')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: T.suggestions.promote }));
    await vi.waitFor(() =>
      expect(navigationMock.router.push).toHaveBeenCalledWith(`/kulup/${ORG}/etkinlikler/ev-1`),
    );
  });

  it('reddet onay ister, 204 → sayfa yenilenir; boş liste boş durum', async () => {
    let rejected = 0;
    server.use(
      http.post(`*/api/v1/orgs/${ORG}/imported-events/${ID}/reject`, () => {
        rejected += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    const { unmount } = renderWithProviders(<ClubSuggestions orgId={ORG} first={first} />);
    await user.click(screen.getByRole('button', { name: T.suggestions.reject }));
    expect(screen.getByText(T.suggestions.rejectConfirm)).toBeTruthy();
    expect(rejected).toBe(0);
    await user.click(screen.getByRole('button', { name: new RegExp(T.suggestions.reject) }));
    await vi.waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(rejected).toBe(1);
    unmount();
    renderWithProviders(<ClubSuggestions orgId={ORG} first={{ items: [] }} />);
    expect(screen.getByText(T.suggestions.empty)).toBeTruthy();
  });
});
