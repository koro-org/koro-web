// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { ImportedEventDTO } from '@/lib/api/generated/model';
import tr from '@/messages/tr.json';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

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

const { ImportedEventList, ImportedEventsSection } =
  await import('./components/imported-event-list');
const { ClubSuggestions } = await import('./components/club-suggestions');
const { navigationMock } = await import('@/test/navigation-mock');

const T = tr.importedEvents;

/** İç içe async sunucu bileşenleri (etiket, zaman, kaynak bağlantısı) çözülüp çizilir. */
async function renderTree(node: Promise<ReactNode>) {
  return renderWithProviders((await resolveServerTree(await node)) as ReactElement);
}
const ID = '0190a000-0000-7000-8000-0000000092a1';
const ORG = '0190a000-0000-7000-8000-0000000092c1';

const DTO: ImportedEventDTO = {
  id: ID,
  kind: 'imported',
  label: 'Otomatik toplandı',
  title: 'Robotik Atölyesi',
  starts_at: '2026-12-05T13:00:00Z',
  all_day: false,
  category: 'workshop',
  location_text: 'B-204',
  source_url: 'https://kulupler.ornek.edu.tr/etkinlik/1',
  source_host: 'kulupler.ornek.edu.tr',
  university_id: '0190a000-0000-7000-8000-0000000092u1',
  club: { id: ORG, name: 'Robotik Kulübü', slug: 'robotik' },
};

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

describe('kartlar (Koro etkinlik kartından ayrı)', () => {
  it('etiket + kaynak, "Kaynağa git" yeni sekme nofollow; görsel ve kayıt düğmesi yok', async () => {
    await renderTree(ImportedEventList({ events: [toImportedEventView(DTO)!] }));
    const card = screen.getByRole('article', { name: 'Robotik Atölyesi' });
    expect(within(card).getByText('Otomatik toplandı · kulupler.ornek.edu.tr')).toBeTruthy();
    const source = within(card).getByRole('link', { name: /Kaynağa git/ });
    expect(source.getAttribute('href')).toBe(DTO.source_url);
    expect(source.getAttribute('target')).toBe('_blank');
    expect(source.getAttribute('rel')).toBe('nofollow noopener');
    expect(within(card).getByRole('link', { name: 'Robotik Atölyesi' }).getAttribute('href')).toBe(
      `/etkinlikler/toplanan/${ID}`,
    );
    expect(within(card).getByRole('link', { name: 'Robotik Kulübü' }).getAttribute('href')).toBe(
      '/kulupler/robotik',
    );
    expect(card.querySelector('img')).toBeNull();
    expect(within(card).queryByRole('button', { name: tr.registration.start })).toBeNull();
    expect(within(card).getByText(/5 Aralık 2026 16:00/)).toBeTruthy();
  });

  it('tüm gün kaydında saat yok; kayıt yoksa bölüm çizilmez', async () => {
    await renderTree(
      ImportedEventList({
        events: [
          toImportedEventView({ ...DTO, starts_at: '2026-12-04T21:00:00Z', all_day: true })!,
        ],
      }),
    );
    expect(screen.getByText('5 Aralık 2026')).toBeTruthy();
    expect(await ImportedEventsSection({ events: [] })).toBeNull();
  });
});

describe('kaldırma isteği (oturumsuz, yalnız gerekçe kodu)', () => {
  it('gerekçe seçilir, gövde yalnız {reason}, Idempotency-Key; 202 → "Kayıt gizlendi"', async () => {
    const seen: { body: unknown; key: string | null }[] = [];
    server.use(
      http.post(`*/api/v1/imported-events/${ID}/removal-requests`, async ({ request }) => {
        seen.push({ body: await request.json(), key: request.headers.get('idempotency-key') });
        return new HttpResponse(null, { status: 202 });
      }),
    );
    const user = userEvent.setup();
    await renderTree(ImportedEventList({ events: [toImportedEventView(DTO)!] }));
    const open = screen.getByRole('button', { name: T.removal.open });
    expect(open.getAttribute('aria-expanded')).toBe('false');
    await user.click(open);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getAllByRole('radio')).toHaveLength(5);
    await user.click(screen.getByRole('radio', { name: T.removal.reasons.incorrect }));
    await user.click(screen.getByRole('button', { name: T.removal.submit }));
    expect(await screen.findByText(T.removal.done)).toBeTruthy();
    expect(seen).toEqual([{ body: { reason: 'incorrect' }, key: expect.any(String) }]);
  });

  it('gerekçesiz gönderilmez; Go hatası metinle', async () => {
    server.use(
      problem('post', `/api/v1/imported-events/${ID}/removal-requests`, {
        code: 'ingest.not_found',
        status: 404,
      }),
    );
    const user = userEvent.setup();
    await renderTree(ImportedEventList({ events: [toImportedEventView(DTO)!] }));
    await user.click(screen.getByRole('button', { name: T.removal.open }));
    await user.click(screen.getByRole('button', { name: T.removal.submit }));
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
