// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { EventCardDTO } from '@/lib/api/generated/model';
import { orgPanelPaths } from '@/lib/routes';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

import type { NextEvent } from './server/overview';

/**
 * Kulüp paneli genel bakış (WEB-177, `kulup-panel`): sıradaki etkinlik ve bekleyen katılma talepleri istatistik
 * döneminden bağımsız, ilk kartlarda. Okumalar taklit; istatistik görünümü ve dönem formu yer tutucu.
 */
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  getTimeZone: async () => 'Europe/Istanbul',
  getFormatter: async () => createFormatter({ locale: 'tr', timeZone: 'Europe/Istanbul' }),
  getTranslations: async (namespace?: string) =>
    createTranslator({ locale: 'tr', messages: tr, namespace: namespace as never }),
}));
vi.mock('@/features/org/metadata', () => ({ orgTitle: () => async () => ({}) }));
vi.mock('@/features/org/server/guard', () => ({
  guardOrgPage: (render: () => Promise<unknown>) => render(),
}));

const ORG = '0190a000-0000-7000-8000-00000000c001';
const EVENT = '0190a000-0000-7000-8000-00000000e001';
const paths = orgPanelPaths('club', ORG);

const state = vi.hoisted(() => ({
  management: true,
  joinPolicy: 'approval' as 'approval' | 'open',
  stats: null as null | { pending: number },
  next: null as unknown,
  nextCalls: [] as unknown[][],
}));

vi.mock('@/features/org/server/context', () => ({
  openOrgPage: async () => ({
    orgId: ORG,
    kind: 'club',
    org: { name: 'Örnek Kulübü', status: 'active', slug: 'ornek' },
    management: state.management,
    role: state.management ? 'club_admin' : 'member',
    paths: (await import('@/lib/routes')).orgPanelPaths('club', ORG),
  }),
}));
vi.mock('@/features/club/server/club', () => ({
  loadClub: async () => ({
    data: {
      university: { name: 'Örnek Üniversitesi' },
      category: 'technology',
      join_policy: state.joinPolicy,
      membership_private: false,
      member_count: 30,
    },
  }),
}));
vi.mock('@/features/club/server/overview', () => ({
  loadNextEvent: async (...args: unknown[]) => {
    state.nextCalls.push(args);
    return state.next;
  },
}));
vi.mock('@/features/stats/server/read', () => ({
  readStats: async () =>
    state.stats
      ? {
          data: {
            range: { from: '2026-09-01', to: '2026-10-31' },
            members: { pending_requests: state.stats.pending },
          },
          invalid: false,
          rejected: {},
          applied: {},
        }
      : null,
}));
vi.mock('@/features/stats/server/panel-filters', () => ({ clubFilterSet: async () => null }));
vi.mock('@/features/stats/components/club-stats', () => ({
  ClubStatsView: () => <section aria-label="İstatistik yer tutucu" />,
}));
vi.mock('@/features/stats/components/parts', () => ({
  StatsRangeForm: () => <form aria-label="Dönem yer tutucu" />,
}));

const { default: Page } = await import('@/app/[locale]/(org)/kulup/[org]/page');

const future: EventCardDTO = {
  event_id: EVENT,
  title: 'Robot Atölyesi',
  slug: 'robot-atolyesi',
  status: 'published',
  starts_at: '2027-02-10T15:00:00Z',
  ends_at: '2027-02-10T17:00:00Z',
  display_timezone: 'Europe/Istanbul',
  capacity: 40,
  requires_registration: true,
} as EventCardDTO;

async function draw(search: Record<string, string> = {}) {
  const tree = await Page({
    params: Promise.resolve({ locale: 'tr', org: ORG }),
    searchParams: Promise.resolve(search),
  });
  return renderWithProviders((await resolveServerTree(tree)) as ReactElement);
}

const card = (name: string) => screen.getByRole('region', { name });
const follows = (a: Element, b: Element) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

beforeEach(() => {
  state.management = true;
  state.joinPolicy = 'approval';
  state.stats = { pending: 3 };
  state.next = { state: 'found', event: future, confirmed: 12 } satisfies NextEvent;
  state.nextCalls = [];
});

describe('kulüp paneli genel bakış (kulup-panel)', () => {
  it('dönem dışındaki yaklaşan etkinlik ilk kartta: ad, tarih, kayıt sayısı, kayıtlar bağlantısı', async () => {
    // Seçili dönem Eylül–Ekim 2026; etkinlik Şubat 2027.
    await draw({ baslangic: '2026-09-01', bitis: '2026-10-31' });
    const next = card('Sıradaki etkinlik');
    expect(within(next).getByRole('link', { name: 'Robot Atölyesi' }).getAttribute('href')).toBe(
      paths.event(EVENT).home,
    );
    expect(within(next).getByText(/10 Şubat 2027/)).toBeTruthy();
    expect(within(next).getByText('12 / 40 onaylı kayıt')).toBeTruthy();
    expect(within(next).getByRole('link', { name: 'Kayıtları gör' }).getAttribute('href')).toBe(
      paths.event(EVENT).registrations,
    );
    // Sıradaki etkinlik dönemden bağımsız okunur.
    expect(state.nextCalls).toHaveLength(1);
    expect(state.nextCalls[0]![0]).toBe(ORG);

    const pending = card('Katılma talepleri');
    expect(within(pending).getByText('3 talep kararını bekliyor')).toBeTruthy();
    expect(
      within(pending).getByRole('link', { name: 'Talepleri incele' }).getAttribute('href'),
    ).toBe(`${paths.members}?durum=pending`);

    // İlk ekran: önce sıradaki iş, sonra dönem formu ve istatistik; yeni etkinlik düğmesi korunur.
    const form = screen.getByRole('form', { name: 'Dönem yer tutucu' });
    expect(follows(next, pending)).toBe(true);
    expect(follows(pending, form)).toBe(true);
    expect(screen.getByRole('link', { name: 'Yeni etkinlik oluştur' }).getAttribute('href')).toBe(
      paths.newEvent,
    );
  });

  it('yaklaşan etkinlik yoksa söyler; istatistik okunamazsa talep sayısı yerine yalnız bağlantı', async () => {
    state.next = { state: 'none' };
    state.stats = null;
    await draw();
    const next = card('Sıradaki etkinlik');
    expect(within(next).getByText('Yayında yaklaşan etkinlik yok.')).toBeTruthy();
    expect(within(next).getByRole('link', { name: 'Etkinliklere git' }).getAttribute('href')).toBe(
      paths.events,
    );
    const pending = card('Katılma talepleri');
    expect(within(pending).queryByText(/kararını bekliyor|Bekleyen katılma talebi yok/)).toBeNull();
    expect(
      within(pending)
        .getByRole('link', { name: 'Bekleyen katılma talepleri' })
        .getAttribute('href'),
    ).toBe(`${paths.members}?durum=pending`);
  });

  it('okunamayan sıradaki etkinlik "yok" diye gösterilmez; açık katılımda talep yoksa kart yok', async () => {
    state.next = null;
    state.joinPolicy = 'open';
    state.stats = { pending: 0 };
    await draw();
    expect(screen.queryByRole('region', { name: 'Sıradaki etkinlik' })).toBeNull();
    expect(screen.queryByText('Yayında yaklaşan etkinlik yok.')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Katılma talepleri' })).toBeNull();
  });

  it('onaylı kulüpte talep yoksa "yok" yazar, bağlantı yok; kayıt istemeyen etkinlikte sayı yerine not', async () => {
    state.stats = { pending: 0 };
    state.next = {
      state: 'found',
      event: { ...future, requires_registration: false, capacity: undefined },
    } satisfies NextEvent;
    await draw();
    const pending = card('Katılma talepleri');
    expect(within(pending).getByText('Bekleyen katılma talebi yok.')).toBeTruthy();
    expect(within(pending).queryByRole('link')).toBeNull();
    const next = card('Sıradaki etkinlik');
    expect(within(next).getByText('Bu etkinlik kayıt istemiyor.')).toBeTruthy();
    expect(within(next).queryByRole('link', { name: 'Kayıtları gör' })).toBeNull();
  });

  it('düz üyede yönetim kartları çizilmez, sıradaki etkinlik okunmaz', async () => {
    state.management = false;
    await draw();
    expect(state.nextCalls).toHaveLength(0);
    expect(screen.queryByRole('region', { name: 'Sıradaki etkinlik' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Katılma talepleri' })).toBeNull();
    expect(screen.getByText('Örnek Üniversitesi')).toBeTruthy();
  });
});
