// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getGetEventUrl } from '@/lib/api/generated/endpoints/events/events';
import {
  getGetClubStatsUrl,
  getGetOrgHomeSummaryUrl,
} from '@/lib/api/generated/endpoints/stats/stats';
import type { ClubEventDTO, ClubStats, EventCardDTO, HomeSummary } from '@/lib/api/generated/model';
import { ApiError } from '@/lib/api/http';
import { orgPanelPaths } from '@/lib/routes';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

import { attendanceChart, clubNumbers, membershipChart, nothingYet } from './home/model';

/**
 * Kulüp paneli Ana sayfa (WEB-197): sıradaki etkinlik satırı, son 30 günün sayıları, iki grafik; ayrıntı Sonuçlar'da.
 */
const { read, context } = vi.hoisted(() => ({ read: vi.fn(), context: vi.fn() }));
vi.mock('@/features/org/server/context', () => ({ openOrgPage: context }));
vi.mock('@/features/org/metadata', () => ({ orgTitle: () => async () => ({}) }));
vi.mock('@/lib/api/server', async () => ({
  ApiError: (await import('@/lib/api/http')).ApiError,
  serverFetch: read,
}));
vi.mock('@/i18n/navigation', async () => ({
  ...(await import('@/test/navigation-mock')).navigationMock,
  permanentRedirect: (to: { href: unknown }) => {
    throw new Error(`308 ${JSON.stringify(to.href)}`);
  },
}));
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  notFound: () => {
    throw new Error('404');
  },
}));
vi.mock('next-intl/server', () => ({
  getLocale: async () => 'tr',
  getTimeZone: async () => 'Europe/Istanbul',
  getFormatter: async () => createFormatter({ locale: 'tr', timeZone: 'Europe/Istanbul' }),
  getTranslations: async (namespace?: string) =>
    createTranslator({
      locale: 'tr',
      timeZone: 'Europe/Istanbul',
      messages: tr,
      namespace: namespace as never,
    }),
}));

const { default: Home } = await import('@/app/[locale]/(org)/kulup/[org]/page');
const { default: Results } = await import('@/app/[locale]/(org)/kulup/[org]/sonuclar/page');

const NOW = new Date('2026-12-21T09:00:00Z');
const ORG = '0190a000-0000-7000-8000-00000000c001';
const EVENT = '0190a000-0000-7000-8000-00000000e001';
const paths = orgPanelPaths('club', ORG);
const H = tr.club.home;
const RANGE = { from: '2026-11-22', to: '2026-12-21' };
const MONTH = getGetClubStatsUrl(ORG, RANGE);
const YEAR = getGetClubStatsUrl(ORG);

const manager = {
  orgId: ORG,
  kind: 'club',
  org: { name: 'Yapay Zekâ Kulübü', status: 'active', slug: 'yapay-zeka' },
  management: true,
  role: 'club_admin',
  paths,
};

function event(over: Partial<ClubEventDTO>): ClubEventDTO {
  return {
    event_id: 'e0',
    title: 'Etkinlik',
    status: 'completed',
    starts_at: '2026-12-10T15:00:00Z',
    ends_at: '2026-12-10T18:00:00Z',
    checkin_enabled: true,
    held: true,
    registered: 0,
    checked_in: 0,
    no_show: 0,
    attendance_rate: null,
    ...over,
  };
}

const EVENTS: ClubEventDTO[] = [
  // Sürüyor: başladı, bitmedi.
  event({
    event_id: 'suren',
    title: 'Hackathon',
    status: 'published',
    starts_at: '2026-12-21T06:00:00Z',
    ends_at: '2026-12-21T15:00:00Z',
    registered: 60,
    checked_in: 5,
    attendance_rate: 0.083,
  }),
  event({ event_id: 'iptal', title: 'İptal', status: 'cancelled', held: false, registered: 12 }),
  event({
    event_id: 'e1',
    title: 'Yapay Zekâ Söyleşisi',
    registered: 80,
    checked_in: 52,
    attendance_rate: 0.65,
  }),
  event({
    event_id: 'e2',
    title: 'Kitap Kulübü',
    registered: 8,
    checked_in: 5,
    attendance_rate: 0.625,
  }),
  event({ event_id: 'e3', title: 'Film Gecesi', checkin_enabled: false, registered: 40 }),
  event({ event_id: 'e4', title: 'Serbest Buluşma' }),
  event({ event_id: 'e5', title: 'Kampüs Turu', registered: 20, attendance_rate: 0 }),
  event({ event_id: 'e6', title: 'Eski Etkinlik', registered: 100, checked_in: 90 }),
];

const MONTHS = [
  { month: '2026-01', joined: 50, left: 0 },
  { month: '2026-07', joined: 1, left: 0 },
  { month: '2026-08', joined: 0, left: 0 },
  { month: '2026-09', joined: 8, left: 2 },
  { month: '2026-10', joined: 14, left: 3 },
  { month: '2026-11', joined: 6, left: 1 },
  { month: '2026-12', joined: 9, left: 3 },
];

const YEAR_STATS: ClubStats = {
  range: { from: '2026-01-01', to: '2026-12-21' },
  members: {
    active: 148,
    pending_requests: 2,
    joined_in_range: 88,
    left_in_range: 9,
    net_growth: 79,
    monthly: MONTHS,
  },
  events: {
    count: 7,
    cancelled: 1,
    registered: 308,
    checked_in: 152,
    no_show: 0,
    attendance_registered: 268,
    attendance_checked_in: 152,
    attendance_rate: 0.567,
    items: EVENTS,
    partial: false,
  },
  sponsorship: { orders: 3, by_status: [] },
};

const MONTH_STATS: ClubStats = {
  ...YEAR_STATS,
  range: RANGE,
  members: { ...YEAR_STATS.members, joined_in_range: 12, left_in_range: 3 },
  events: {
    ...YEAR_STATS.events,
    count: 3,
    cancelled: 0,
    registered: 178,
    checked_in: 124,
    attendance_registered: 178,
    attendance_checked_in: 124,
    attendance_rate: 0.697,
    items: EVENTS.slice(2, 5),
  },
  sponsorship: {
    orders: 2,
    by_status: [
      { key: 'in_fulfilment', count: 1 },
      { key: 'completed', count: 1 },
    ],
  },
};

const SUMMARY: HomeSummary = {
  org_kind: 'club',
  range: RANGE,
  todos: [],
  metrics: [
    { key: 'members', format: 'count', value: 148 },
    { key: 'registrations', format: 'count', value: 178 },
    { key: 'attendance_rate', format: 'rate', value: 0.697 },
    { key: 'sponsorship_orders', format: 'count', value: 2 },
  ],
};

const card = {
  event_id: EVENT,
  title: 'Açık Kaynak Katkı Günü',
  slug: 'acik-kaynak',
  status: 'published',
  starts_at: '2026-12-30T15:00:00Z',
  ends_at: '2026-12-30T17:00:00Z',
  display_timezone: 'Europe/Istanbul',
  capacity: 80,
  requires_registration: true,
} as EventCardDTO;

type Read<T> = T | number;
const world = {
  summary: SUMMARY as Read<HomeSummary>,
  month: MONTH_STATS as Read<ClubStats>,
  year: YEAR_STATS as Read<ClubStats>,
  next: card as EventCardDTO | null | number,
  commerce: true,
};
const initial = { ...world };

const reads = () => read.mock.calls.map(([path]) => path as string);

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  Object.assign(world, initial);
  context.mockResolvedValue(manager);
  read.mockReset();
  const give = <T,>(value: Read<T>) => {
    if (typeof value === 'number') throw new ApiError(value, { code: `status_${value}` } as never);
    return { status: 200, data: value };
  };
  read.mockImplementation(async (path: string) => {
    if (path === getGetOrgHomeSummaryUrl(ORG)) return give(world.summary);
    if (path === MONTH) return give(world.month);
    if (path.startsWith(YEAR)) return give(world.year);
    if (path === getGetEventUrl(EVENT)) {
      return give({ ...card, checkin_enabled: true, confirmed_count: 42 });
    }
    if (path.includes('/events?')) {
      return give(
        typeof world.next === 'number' ? world.next : { items: world.next ? [world.next] : [] },
      );
    }
    if (path.includes('/offerings')) return give({ items: world.commerce ? [{}] : [] });
    if (path.includes('/payees')) return give({ items: [] });
    if (path === `/api/v1/clubs/${ORG}`) {
      return give({
        university: { name: 'Örnek Üniversitesi' },
        category: 'technology',
        join_policy: 'open',
        membership_private: false,
        member_count: 148,
      });
    }
    throw new Error(path);
  });
});
afterEach(() => vi.useRealTimers());

type PageOf = typeof Home;
async function draw(search: Record<string, string> = {}, Page: PageOf = Home) {
  const tree = await Page({
    params: Promise.resolve({ locale: 'tr', org: ORG }),
    searchParams: Promise.resolve(search),
  });
  return renderWithProviders((await resolveServerTree(tree)) as ReactElement);
}

const region = (name: string) => screen.getByRole('region', { name });
const paragraph = (scope: HTMLElement, text: string) =>
  within(scope).getByText((_, el) => el?.tagName === 'P' && el.textContent === text);
/** Sayı kutusu: ad → [sayı, cümle]. */
function numbers() {
  return Object.fromEntries(
    [...region(H.sayilar.baslik).querySelectorAll('dl > div')].map((box) => {
      const [name, ...rest] = [...box.children].map((el) => el.textContent);
      return [name, rest];
    }),
  );
}
const A = H.sayilar.ad;

describe('kulüp ana sayfasının modeli (saf)', () => {
  const contextOf = (stats: ClubStats, value: number | null, key = 'attendance_rate') =>
    clubNumbers(
      [{ key: key as never, format: key === 'attendance_rate' ? 'rate' : 'count', value }],
      stats,
      true,
    )[0]!;
  const withEvents = (over: Partial<ClubStats['events']>): ClubStats => ({
    ...MONTH_STATS,
    events: { ...MONTH_STATS.events, ...over },
  });

  it('katılım oranı: payı ve paydası okutmalı etkinliklerden; 10 kayıttan azsa yüzde yok', () => {
    expect(contextOf(MONTH_STATS, 0.697)).toMatchObject({
      sayi: { tur: 'oran', deger: 0.697 },
      context: { id: 'geldi', values: { registered: 178, checkedIn: 124 } },
    });
    // Bir kısmı okutmasız: payda "Etkinlik kaydı"ndan küçük, cümle nedenini söyler.
    expect(
      contextOf(withEvents({ attendance_registered: 120, attendance_checked_in: 84 }), 0.7),
    ).toMatchObject({
      sayi: { tur: 'oran' },
      context: { id: 'okutulanlardaGeldi', values: { registered: 120, checkedIn: 84 } },
    });
    expect(
      contextOf(
        withEvents({ registered: 6, attendance_registered: 6, attendance_checked_in: 4 }),
        0.667,
      ),
    ).toMatchObject({
      sayi: { tur: 'gosterilmiyor' },
      context: { id: 'geldi', values: { registered: 6, checkedIn: 4 } },
    });
  });

  it('oran yoksa: okutulmadıysa söyler, kayıt yoksa susar; %0 yalnız okutma açıkken', () => {
    const none = { attendance_registered: 0, attendance_checked_in: 0 };
    expect(contextOf(withEvents({ registered: 40, ...none }), null)).toMatchObject({
      sayi: { tur: 'veriYok' },
      context: { id: 'okutulmadi' },
    });
    expect(contextOf(withEvents({ registered: 0, ...none }), null).context).toBeNull();
    expect(
      contextOf(
        withEvents({ registered: 30, attendance_registered: 30, attendance_checked_in: 0 }),
        0,
      ),
    ).toMatchObject({ sayi: { tur: 'oran', deger: 0 }, context: { id: 'geldi' } });
  });

  it('eski sunucu yeni alanları vermez: oran gösterilmez, cümle yok', () => {
    const { attendance_registered: _r, attendance_checked_in: _c, ...old } = MONTH_STATS.events;
    const stats = { ...MONTH_STATS, events: old as ClubStats['events'] };
    expect(contextOf(stats, 0.4)).toMatchObject({ sayi: { tur: 'gosterilmiyor' }, context: null });
    expect(contextOf(stats, null)).toMatchObject({ sayi: { tur: 'veriYok' }, context: null });
  });

  it('kayıt sayısının cümlesi: etkinlik yok, kayıt yok ve kısaltılmış liste ayrılır', () => {
    const of = (over: Partial<ClubStats['events']>) =>
      contextOf(withEvents(over), 0, 'registrations').context;
    expect(of({})).toEqual({ id: 'etkinlikte', values: { count: 3 } });
    expect(of({ items: [], count: 0 })).toEqual({ id: 'etkinlikYok', values: {} });
    expect(of({ registered: 0 })).toEqual({ id: 'kayitYok', values: { count: 3 } });
    expect(of({ count: 60 })).toBeNull();
  });

  it('katılım grafiği: biten son 5 etkinlik; süren ve iptal girmez, okutmasız toplama katılmaz', () => {
    const chart = attendanceChart(EVENTS, NOW);
    expect(chart.rows.map((r) => [r.id, r.checkedIn, r.rate])).toEqual([
      ['e1', 52, 0.65],
      ['e2', 5, null],
      ['e3', null, null],
      ['e4', 0, null],
      ['e5', 0, 0],
    ]);
    expect(chart.more).toBe(true);
    expect(chart.total).toEqual({ count: 3, registered: 108, checkedIn: 57 });
  });

  it('katılım grafiği, eski sunucu: bitiş ve okutma ayarı yok; girişi olmayan etkinlik %0 sayılmaz', () => {
    const old = EVENTS.slice(2, 5).map(
      ({ ends_at: _e, checkin_enabled: _c, ...item }) => ({ ...item }) as ClubEventDTO,
    );
    const chart = attendanceChart(old, NOW);
    expect(chart.rows.map((r) => r.checkedIn)).toEqual([52, 5, null]);
    expect(chart.total).toEqual({ count: 2, registered: 88, checkedIn: 57 });
  });

  it('üyelik: son altı ay; hareketli ay ikiden azsa çubuk yok', () => {
    expect(membershipChart(MONTHS)).toMatchObject({ joined: 38, left: 9, drawn: true });
    expect(membershipChart(MONTHS).months).toHaveLength(6);
    expect(membershipChart(MONTHS.slice(1, 3))).toMatchObject({ joined: 1, drawn: false });
  });

  it('yeni kulüp: etkinlik yok ve tek katılım yöneticinin kendisi', () => {
    const fresh = (joined: number, left = 0): ClubStats => ({
      ...YEAR_STATS,
      members: { ...YEAR_STATS.members, joined_in_range: joined, left_in_range: left },
      events: { ...YEAR_STATS.events, count: 0, items: [] },
    });
    expect(nothingYet(fresh(1))).toBe(true);
    expect(nothingYet(fresh(2))).toBe(false);
    expect(nothingYet(fresh(0, 1))).toBe(false);
    expect(nothingYet(YEAR_STATS)).toBe(false);
  });
});

describe('kulüp ana sayfası (WEB-197)', () => {
  it('sıradaki etkinlik, dört sayı ve cümleleri; sayılar listelerine gider', async () => {
    await draw();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ana sayfa');
    const next = within(region(H.siradaki.baslik));
    expect(next.getByRole('link', { name: card.title }).getAttribute('href')).toBe(
      paths.event(EVENT).home,
    );
    expect(next.getByText('30 Aralık Çarşamba 18:00')).toBeTruthy();
    expect(next.getByText(/42 \/ 80 onaylı kayıt/)).toBeTruthy();
    expect(next.getByRole('link', { name: H.siradaki.kayitlar }).getAttribute('href')).toBe(
      paths.event(EVENT).registrations,
    );
    // Etkinlik günü değil.
    expect(next.queryByRole('link', { name: H.siradaki.kapi })).toBeNull();

    expect(numbers()).toEqual({
      [A.members]: ['148', '12 kişi katıldı, 3 kişi ayrıldı'],
      [A.registrations]: ['178', 'Yapılan 3 etkinlikte'],
      [A.attendance_rate]: ['%69,7', '178 kayıttan 124 kişi geldi'],
      [A.sponsorship_orders]: ['2', '1 tanesi teslim bekliyor'],
    });
    const strip = within(region(H.sayilar.baslik));
    for (const [name, href] of [
      [A.members, paths.members],
      [A.registrations, paths.events],
      [A.attendance_rate, paths.results],
      [A.sponsorship_orders, paths.sales],
      [H.sayilar.tumu, paths.results],
    ] as const) {
      expect(strip.getByRole('link', { name }).getAttribute('href')).toBe(href);
    }
    // Sayılar özetin dönemiyle, grafikler varsayılan dönemle; katılımcı listesi okunmaz.
    expect(reads()).toContain(MONTH);
    expect(reads()).toContain(YEAR);
    expect(reads().filter((path) => /registrations/.test(path))).toEqual([]);
    // Eski kartlar yok.
    for (const gone of ['Kulüp profilini düzenle', 'Üyelik istekleri', tr.stats.range.apply]) {
      expect(screen.queryByText(gone)).toBeNull();
    }
  });

  it('Etkinliklere katılım: cümle, satırlar ve tablo; okutmasız etkinlik %0 değil', async () => {
    await draw();
    const K = H.katilim;
    const kart = region(K.baslik);
    paragraph(kart, 'Girişte bilet okutulan 3 etkinlikte 108 kayıttan 57 kişi geldi.');
    expect(
      within(kart)
        .getAllByRole('img')
        .map((el) => el.getAttribute('aria-label')),
    ).toEqual([
      'Yapay Zekâ Söyleşisi: 80 kayıttan 52 kişi geldi, %65',
      'Kitap Kulübü: 8 kayıttan 5 kişi geldi',
      'Kampüs Turu: 20 kayıttan 0 kişi geldi, %0',
    ]);
    const list = within(kart)
      .getAllByRole('listitem')
      .map((el) => el.textContent);
    expect(list).toEqual([
      'Yapay Zekâ Söyleşisi52 / 80%65',
      'Kitap Kulübü5 / 8',
      `Film Gecesi${K.okutulmadi}`,
      `Serbest Buluşma${K.kayitYok}`,
      'Kampüs Turu0 / 20%0',
    ]);
    expect(within(kart).getByRole('link', { name: 'Film Gecesi' }).getAttribute('href')).toBe(
      paths.event('e3').registrations,
    );
    const cells = (name: string) =>
      [...within(kart).getByRole('row', { name: new RegExp(name), hidden: true }).children].map(
        (el) => el.textContent,
      );
    expect(cells('Kitap Kulübü')).toEqual(['Kitap Kulübü', '8', '5', K.tablo.gizli]);
    expect(cells('Film Gecesi')).toEqual(['Film Gecesi', '40', K.tablo.okutulmadi, '—']);
    expect(within(kart).getByText('Son 12 ayda biten en yeni 5 etkinlik.')).toBeTruthy();
  });

  it('hiçbir etkinlikte okutma yoksa bunu ve ayarın yerini söyler; oran "veri yok"', async () => {
    const items = [
      event({ event_id: 'e3', title: 'Film Gecesi', checkin_enabled: false, registered: 40 }),
    ];
    const events = {
      ...YEAR_STATS.events,
      count: 1,
      cancelled: 0,
      registered: 40,
      checked_in: 0,
      attendance_registered: 0,
      attendance_checked_in: 0,
      attendance_rate: null,
      items,
    };
    world.year = { ...YEAR_STATS, events };
    world.month = { ...MONTH_STATS, events };
    world.summary = {
      ...SUMMARY,
      metrics: SUMMARY.metrics!.map((m) =>
        m.key === 'attendance_rate' ? { ...m, value: null } : m,
      ),
    };
    await draw();
    const kart = region(H.katilim.baslik);
    paragraph(kart, 'Son etkinliğinde girişte bilet okutulmadı.');
    expect(within(kart).getByText(H.katilim.okutmaIpucu)).toBeTruthy();
    expect(H.katilim.okutmaIpucu).toContain(tr.eventsManage.form.checkin);
    expect(within(kart).queryByRole('img')).toBeNull();
    expect(numbers()[A.attendance_rate]).toEqual(['veri yok', H.baglam.okutulmadi]);
  });

  it('Üyelik: cümle, son altı ay ("Bu ay"), ayrılanlar tabloda', async () => {
    await draw();
    const kart = region(H.uyelik.baslik);
    paragraph(kart, 'Son 6 ayda 38 kişi katıldı, 9 kişi ayrıldı.');
    const rows = within(kart).getAllByRole('row', { hidden: true }).slice(1);
    expect(rows.map((row) => [...row.children].map((el) => el.textContent))).toEqual([
      ['Temmuz', '1', '0'],
      ['Ağustos', '0', '0'],
      ['Eylül', '8', '2'],
      ['Ekim', '14', '3'],
      ['Kasım', '6', '1'],
      ['Bu ay', '9', '3'],
    ]);
    expect(within(kart).getByRole('link', { name: H.uyelik.git }).getAttribute('href')).toBe(
      paths.members,
    );
  });

  it('ticaret kapalıysa üç sayı', async () => {
    world.commerce = false;
    await draw();
    expect(Object.keys(numbers())).toEqual([A.members, A.registrations, A.attendance_rate]);
  });

  it('etkinlik günü ve giriş kontrolü açıksa "Kapıyı aç"; süren etkinlik söylenir', async () => {
    world.next = {
      ...card,
      starts_at: '2026-12-21T08:00:00Z',
      ends_at: '2026-12-21T12:00:00Z',
    };
    const base = read.getMockImplementation()!;
    let checkin = true;
    read.mockImplementation(async (path: string) =>
      path === getGetEventUrl(EVENT)
        ? {
            status: 200,
            data: {
              ...(world.next as EventCardDTO),
              checkin_enabled: checkin,
              confirmed_count: 42,
            },
          }
        : base(path),
    );
    const view = await draw();
    const door = screen.getByRole('link', { name: H.siradaki.kapi });
    expect(door.getAttribute('href')).toBe(paths.event(EVENT).door);
    expect(screen.getByText(/^Şu an sürüyor/)).toBeTruthy();
    view.unmount();
    checkin = false;
    await draw();
    expect(screen.queryByRole('link', { name: H.siradaki.kapi })).toBeNull();
  });

  it('sıradaki etkinlik: yoksa söyler; okunamazsa satır yok; kayıtsız etkinlikte sayı ve bağlantı yok', async () => {
    world.next = null;
    let view = await draw();
    expect(within(region(H.siradaki.baslik)).getByText(H.siradaki.yok)).toBeTruthy();
    expect(screen.getByRole('link', { name: H.siradaki.etkinlikler }).getAttribute('href')).toBe(
      paths.events,
    );
    view.unmount();
    world.next = 503;
    view = await draw();
    expect(screen.queryByRole('region', { name: H.siradaki.baslik })).toBeNull();
    expect(screen.queryByText(H.siradaki.yok)).toBeNull();
    view.unmount();
    world.next = { ...card, requires_registration: false };
    await draw();
    const next = within(region(H.siradaki.baslik));
    expect(next.getByText(new RegExp(H.siradaki.kayitsiz))).toBeTruthy();
    expect(next.queryByRole('link', { name: H.siradaki.kayitlar })).toBeNull();
  });

  it('yeni kulüp: sayılar cümlesiz, grafiklerin yerinde tek kutu', async () => {
    const empty: ClubStats = {
      ...YEAR_STATS,
      members: {
        ...YEAR_STATS.members,
        active: 1,
        joined_in_range: 1,
        left_in_range: 0,
        monthly: [{ month: '2026-12', joined: 1, left: 0 }],
      },
      events: {
        ...YEAR_STATS.events,
        count: 0,
        cancelled: 0,
        registered: 0,
        attendance_registered: 0,
        attendance_checked_in: 0,
        attendance_rate: null,
        items: [],
      },
    };
    world.year = empty;
    world.month = empty;
    world.next = null;
    world.summary = {
      ...SUMMARY,
      metrics: SUMMARY.metrics!.map((m) => ({
        ...m,
        value: m.key === 'members' ? 1 : m.format === 'rate' ? null : 0,
      })),
    };
    await draw();
    expect(Object.values(numbers())).toEqual([['1'], ['0'], ['veri yok'], ['0']]);
    expect(screen.getByText(H.bos.metin)).toBeTruthy();
    expect(screen.queryByRole('region', { name: H.katilim.baslik })).toBeNull();
    expect(screen.queryByRole('region', { name: H.uyelik.baslik })).toBeNull();
  });

  it('okuma hataları yerinde: özet, dönem ve yıl birbirini düşürmez', async () => {
    const error = tr.company.insights.hata.baslik;
    world.month = 503;
    let view = await draw();
    // Dönem istatistiği yoksa sayılar cümlesiz; oranın kaç kayda dayandığı bilinmez.
    expect(Object.values(numbers())).toEqual([['148'], ['178'], ['Gösterilmiyor'], ['2']]);
    expect(region(H.katilim.baslik)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    view.unmount();

    world.month = MONTH_STATS;
    world.year = 502;
    view = await draw();
    expect(numbers()[A.members]).toEqual(['148', '12 kişi katıldı, 3 kişi ayrıldı']);
    expect(screen.getByRole('alert').textContent).toContain(error);
    expect(screen.queryByRole('region', { name: H.katilim.baslik })).toBeNull();
    view.unmount();

    world.year = YEAR_STATS;
    world.summary = 503;
    await draw();
    expect(screen.getByRole('alert').textContent).toContain(error);
    expect(screen.queryByRole('region', { name: H.sayilar.baslik })).toBeNull();
    expect(region(H.uyelik.baslik)).toBeTruthy();
    expect(region(H.siradaki.baslik)).toBeTruthy();
  });

  it('Go içgörü vermezse (hassas kulüpte platform personeli 404, eksik MFA 403) yalnız kulüp özeti', async () => {
    for (const status of [404, 403]) {
      world.summary = status;
      world.year = status;
      world.next = status;
      const view = await draw();
      expect(screen.getByText('Örnek Üniversitesi')).toBeTruthy();
      expect(screen.queryByRole('region', { name: H.sayilar.baslik })).toBeNull();
      expect(screen.queryByRole('region', { name: H.katilim.baslik })).toBeNull();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(reads()).not.toContain(MONTH);
      view.unmount();
    }
  });

  it('yönetici olmayan üye kısa özeti görür; istatistik ve etkinlik okunmaz, adres yönlenmez', async () => {
    context.mockResolvedValue({ ...manager, management: false, role: 'member' });
    await draw({ baslangic: '2026-09-01' });
    expect(screen.getByText('Örnek Üniversitesi')).toBeTruthy();
    expect(reads()).toEqual([`/api/v1/clubs/${ORG}`]);
    expect(screen.queryByRole('link', { name: H.etkinlikOlustur })).toBeNull();
  });

  it('eski dönem ve etkinlik bağlantıları Sonuçlar’a gider; başka parametre yönlendirmez', async () => {
    await expect(
      draw({ baslangic: '2026-09-01', bitis: '2026-10-31', etkinlik: EVENT, x: '1' }),
    ).rejects.toThrow(
      `308 ${JSON.stringify({
        pathname: paths.results,
        query: { baslangic: '2026-09-01', bitis: '2026-10-31', etkinlik: EVENT },
      })}`,
    );
    await draw({ x: '1' });
    expect(region(H.sayilar.baslik)).toBeTruthy();
  });
});

describe('kulüp Sonuçlar sayfası (WEB-197)', () => {
  it('dönem formu bu sayfaya gönderir; üç bölüm; okutmasız etkinlik oranın yerinde yazar', async () => {
    await draw({ baslangic: '2026-11-22', bitis: '2026-12-21' }, Results);
    expect(reads()).toEqual([MONTH]);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Sonuçlar');
    const form = screen.getByRole('form', { name: tr.stats.range.label });
    // Form kendi adresine gönderir; varsayılana dönüş de bu sayfadır.
    expect(form.getAttribute('method')).toBe('get');
    expect(screen.getByRole('link', { name: tr.stats.range.reset }).getAttribute('href')).toBe(
      paths.results,
    );
    const S = tr.stats.club;
    for (const name of [S.members.title, S.events.title, S.sponsorship.title]) region(name);
    const row = within(region(S.events.title)).getByRole('row', { name: /Film Gecesi/ });
    expect(row.textContent).toContain(S.events.notScanned);
  });

  it('5xx yerinde hata; 403 erişim ekranı; 404 bulunamadı', async () => {
    world.year = 503;
    const view = await draw({}, Results);
    expect(screen.getByRole('alert')).toBeTruthy();
    view.unmount();
    world.year = 403;
    await draw({}, Results);
    expect(screen.getByText(tr.org.forbidden.title)).toBeTruthy();
    world.year = 404;
    await expect(draw({}, Results)).rejects.toThrow('404');
  });
});
