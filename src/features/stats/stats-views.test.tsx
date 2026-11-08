// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { OrgContext } from '@/features/org/server/context';
import type {
  ClubStats,
  CompanyStats,
  PlatformStats,
  ProductMetricsDTO,
  UniversityStats,
} from '@/lib/api/generated/model';
import tr from '@/messages/tr.json';
import { ADMIN_PATHS, orgPanelPaths } from '@/lib/routes';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  getFormatter: async () => createFormatter({ locale: 'tr', timeZone: 'Europe/Istanbul' }),
  getTranslations: async (arg?: string | { namespace?: string }) =>
    createTranslator({
      locale: 'tr',
      messages: tr,
      namespace: (typeof arg === 'string' ? arg : arg?.namespace) as never,
    }),
}));

const { PlatformOverview, ProductMetrics } = await import('./components/admin-stats');
const { ClubStatsView } = await import('./components/club-stats');
const { CompanyStatsView } = await import('./components/company-stats');
const { UniversityStatsView } = await import('./components/university-stats');
const { StatsRangeForm } = await import('./components/parts');

const T = tr.stats;
const ORG = '0192f0a4-1111-7000-8000-000000000001';
const RANGE = { from: '2026-10-03', to: '2026-11-01' };

async function draw(node: ReactNode) {
  return renderWithProviders((await resolveServerTree(node)) as ReactElement);
}

/** Kutucuğun değeri (`<dt>` adı → aynı kutudaki ilk `<dd>`). */
function stat(scope: HTMLElement, label: string): string {
  const dt = within(scope).getByText(label, { selector: 'dt' });
  return dt.nextElementSibling?.textContent ?? '';
}

const section = (name: string) => screen.getByRole('region', { name });

function ctx(kind: 'club' | 'company'): OrgContext {
  return { orgId: ORG, kind, paths: orgPanelPaths(kind, ORG) } as unknown as OrgContext;
}

const PLATFORM_STATS: PlatformStats = {
  range: RANGE,
  queues: {
    org_reviews: 2,
    club_claims: 3,
    content_reports: 4,
    kvkk_requests: null,
    student_documents: 0,
  },
  users: {
    total: 1200,
    new_in_range: 40,
    email_verified: 1100,
    verified_students: 800,
    by_status: [
      { key: 'active', count: 1150 },
      { key: 'yeni_durum', count: 1 },
    ],
    by_persona: [{ key: 'student', count: 1000 }],
  },
  orgs: {
    new_in_range: 5,
    by_kind: [
      {
        kind: 'club',
        total: 30,
        new_in_range: 2,
        by_status: [{ key: 'active', count: 28 }],
      },
    ],
  },
  content: {
    posts_by_status: [{ key: 'published', count: 50 }],
    published_in_range: 12,
    reports_by_status: [{ key: 'open', count: 4 }],
    reports_in_range: 6,
  },
  events: {
    upcoming: 9,
    held_in_range: 11,
    cancelled_in_range: 1,
    registered: 200,
    checked_in: 150,
    attendance_rate: 0.75,
  },
};

describe('yönetim ana sayfası istatistikleri', () => {
  it('ürün ölçümleri: kuzey yıldızı, bastırılmış değer, oran, tutar, veri yok', async () => {
    const metrics: ProductMetricsDTO = {
      from: RANGE.from,
      to: RANGE.to,
      as_of: '2026-11-01T09:00:00Z',
      period: [
        {
          metric: 'paying_companies',
          unit: 'count',
          numerator: 7,
          denominator: null,
          value: 7,
          suppressed: false,
        },
        {
          metric: 'engaged_verified_students',
          unit: 'count',
          numerator: null,
          denominator: null,
          value: null,
          suppressed: true,
        },
        {
          metric: 'event_attendance_rate',
          unit: 'ratio',
          numerator: 30,
          denominator: 40,
          value: 0.75,
          suppressed: false,
        },
        {
          metric: 'revenue_per_paying_company',
          unit: 'kurus',
          numerator: 1000000,
          denominator: 4,
          value: 250000,
          suppressed: false,
        },
        {
          metric: 'package_renewal_rate',
          unit: 'ratio',
          numerator: 0,
          denominator: 0,
          value: null,
          suppressed: false,
        },
      ],
      current: [
        {
          metric: 'yeni_olcum',
          unit: 'count',
          numerator: 3,
          denominator: null,
          value: 3,
          suppressed: false,
        },
      ],
    };
    await draw(<ProductMetrics metrics={metrics} />);
    const s = section(T.metrics.title);
    const grids = s.querySelectorAll('dl');
    // Kuzey yıldızı ilk kutucukta, tek başına.
    expect(grids[0]!.querySelectorAll('dt')).toHaveLength(1);
    expect(stat(s, T.metrics.names.engaged_verified_students)).toBe(T.metrics.suppressed);
    expect(stat(s, T.metrics.names.paying_companies)).toBe('7');
    expect(stat(s, T.metrics.names.event_attendance_rate)).toBe('%75');
    expect(within(s).getByText('30 / 40')).toBeTruthy();
    expect(stat(s, T.metrics.names.revenue_per_paying_company)).toMatch(/2\.500,00/);
    expect(stat(s, T.metrics.names.package_renewal_rate)).toBe(T.metrics.noData);
    // Çevirisi olmayan ölçüm kodu ham gösterilir.
    expect(stat(s, 'yeni_olcum')).toBe('3');
  });

  it('operasyon sayıları: kuyruklar bağlantılı, kırılımlar çevrili, oran yüzde', async () => {
    await draw(<PlatformOverview stats={PLATFORM_STATS} />);
    const queues = section(T.admin.queues.title);
    expect(stat(queues, T.admin.queues.orgReviews)).toMatch(/^2/);
    // BE-192: `null` = o kuyruğu işleyemezsin (satır yok); 0 gösterilir.
    expect(within(queues).getAllByRole('link', { name: T.admin.queues.open })).toHaveLength(4);
    expect(within(queues).queryByText(T.admin.queues.kvkkRequests)).toBeNull();
    expect(stat(queues, T.admin.queues.studentDocuments)).toMatch(/^0/);
    const users = section(T.admin.users.title);
    expect(stat(users, T.admin.users.total)).toBe('1.200');
    expect(stat(users, tr.admin.users.statuses.active)).toBe('1.150');
    expect(stat(users, 'yeni_durum')).toBe('1');
    expect(stat(users, tr.auth.personas.student)).toBe('1.000');
    const orgs = section(T.admin.orgs.title);
    expect(stat(orgs, tr.admin.orgKinds.club)).toMatch(/^30/);
    expect(
      within(orgs).getByText(`dönemde 2 yeni · ${tr.admin.orgStatuses.active}: 28`),
    ).toBeTruthy();
    const events = section(T.admin.events.title);
    expect(stat(events, T.events.attendanceRate)).toBe('%75');
  });

  it('KVKK kuyruğu: dpo olmayan platform yöneticisine "ikinci onay" etiketi, başvurulara bağlantı', async () => {
    await draw(
      <PlatformOverview
        stats={{ ...PLATFORM_STATS, queues: { ...PLATFORM_STATS.queues, kvkk_requests: 0 } }}
        kvkkSecondApprovalOnly
      />,
    );
    const queues = section(T.admin.queues.title);
    expect(stat(queues, T.admin.queues.kvkkRequestsSecondApproval)).toMatch(/^0/);
    expect(within(queues).queryByText(T.admin.queues.kvkkRequests)).toBeNull();
    const links = within(queues).getAllByRole('link', { name: T.admin.queues.open });
    expect(links.map((l) => l.getAttribute('href'))).toEqual(
      expect.arrayContaining([
        expect.stringContaining(ADMIN_PATHS.dataRequests),
        expect.stringContaining(ADMIN_PATHS.eduVerifications),
      ]),
    );
  });

  it('aralık seçici: Go’nun aralığıyla dolu GET formu, geçersiz uyarısı, varsayılana dönüş', async () => {
    await draw(
      <StatsRangeForm id="r" path="/admin" range={RANGE} today="2026-11-01" invalid={true} />,
    );
    const form = screen.getByRole('form', { name: T.range.label });
    expect(form.getAttribute('method')).toBe('get');
    expect((screen.getByLabelText(T.range.from) as HTMLInputElement).value).toBe(RANGE.from);
    expect((screen.getByLabelText(T.range.to) as HTMLInputElement).name).toBe('bitis');
    expect(screen.getByRole('status').textContent).toBe(T.range.invalid);
    expect(screen.getByRole('link', { name: T.range.reset }).getAttribute('href')).toBe('/admin');
    expect(screen.getByText(/Dönem: 3 Eki 2026 – 1 Kas 2026/)).toBeTruthy();
  });
});

describe('kulüp paneli istatistikleri', () => {
  it('üye büyümesi, ay tablosu, etkinlik oranı (yapılmamışta yok), sponsorluk', async () => {
    const stats: ClubStats = {
      range: RANGE,
      members: {
        active: 120,
        pending_requests: 3,
        joined_in_range: 15,
        left_in_range: 5,
        net_growth: 10,
        monthly: [{ month: '2026-10', joined: 15, left: 5 }],
      },
      events: {
        count: 2,
        cancelled: 0,
        registered: 80,
        checked_in: 60,
        no_show: 20,
        attendance_rate: 0.75,
        partial: false,
        items: [
          {
            event_id: 'e1',
            title: 'Robot Yarışması',
            starts_at: '2026-10-20T10:00:00Z',
            status: 'completed',
            held: true,
            registered: 80,
            checked_in: 60,
            no_show: 20,
            attendance_rate: 0.75,
          },
          {
            event_id: 'e2',
            title: 'Kodlama Atölyesi',
            starts_at: '2026-12-01T10:00:00Z',
            status: 'published',
            held: false,
            registered: 10,
            checked_in: 0,
            no_show: 0,
            attendance_rate: null,
          },
        ],
      },
      sponsorship: { orders: 4, by_status: [{ key: 'paid', count: 4 }] },
    };
    await draw(<ClubStatsView stats={stats} ctx={ctx('club')} />);
    const members = section(T.club.members.title);
    expect(stat(members, T.club.members.net)).toBe('+10');
    expect(within(members).getByRole('rowheader', { name: 'Ekim 2026' })).toBeTruthy();
    const events = section(T.club.events.title);
    const held = within(events).getByRole('row', { name: /Robot Yarışması/ });
    expect(within(held).getByText('%75')).toBeTruthy();
    const upcoming = within(events).getByRole('row', { name: /Kodlama Atölyesi/ });
    expect(within(upcoming).getByText(T.club.events.notHeld)).toBeTruthy();
    expect(within(events).getByRole('link', { name: 'Robot Yarışması' }).getAttribute('href')).toBe(
      `/kulup/${ORG}/etkinlikler/e1`,
    );
    const sponsorship = section(T.club.sponsorship.title);
    expect(stat(sponsorship, tr.sales.orderStatuses.paid)).toBe('4');
  });
});

describe('şirket paneli istatistikleri', () => {
  it('kitle tahminleri (< 10 / N+), kabul oranı yoksa —, paket', async () => {
    const stats: CompanyStats = {
      range: RANGE,
      audience: {
        active_segments: 2,
        segments: [
          {
            segment_id: 's1',
            name: 'Bilgisayar 3. sınıf',
            estimate: { below_threshold: false, count: 150 },
          },
          {
            segment_id: 's2',
            name: 'Küçük grup',
            estimate: { below_threshold: true, count: null },
          },
        ],
      },
      posts: { published: 3, targeted: 1, likes: 40, saves: 5 },
      dispatches: {
        count: 1,
        by_status: [{ key: 'completed', count: 1 }],
        eligible: { below_threshold: false, count: 100 },
        sent: { below_threshold: true, count: null },
      },
      contact_requests: {
        sent: 2,
        by_status: [{ key: 'pending', count: 2 }],
        acceptance_rate: null,
      },
      package: [
        {
          feature: 'contact_request',
          total: 10,
          used: 2,
          remaining: 8,
        },
      ],
    };
    await draw(<CompanyStatsView stats={stats} ctx={ctx('company')} />);
    const audience = section(T.company.audience.title);
    expect(within(audience).getByRole('row', { name: /Bilgisayar 3\. sınıf/ }).textContent).toMatch(
      /150\+/,
    );
    expect(within(audience).getByRole('row', { name: /Küçük grup/ }).textContent).toMatch(/< 10/);
    const dispatches = section(T.company.dispatches.title);
    expect(stat(dispatches, T.company.dispatches.eligible)).toBe('100+');
    expect(stat(dispatches, T.company.dispatches.sent)).toBe('< 10');
    const contacts = section(T.company.contacts.title);
    expect(stat(contacts, T.company.contacts.acceptanceRate)).toBe('—');
    const pkg = section(T.company.package.title);
    expect(
      within(pkg).getByRole('row', { name: new RegExp(tr.entitlements.features.contact_request) })
        .textContent,
    ).toMatch(/1028/);
  });
});

describe('üniversite paneli istatistikleri', () => {
  const stats: UniversityStats = {
    range: RANGE,
    students: {
      total: { below_threshold: false, count: 2500 },
      new_in_range: { below_threshold: true, count: null },
      by_degree_level: [{ key: 'bachelor', count: 2000 }],
      by_class_year: [{ key: '3', count: 600 }],
      by_department: [
        { key: 'd1', count: 300 },
        { key: 'd-bilinmeyen', count: 50 },
      ],
    },
    clubs: {
      total: 40,
      claimed: 30,
      active_in_range: 12,
      events_in_range: 25,
      participants: { below_threshold: false, count: 900 },
      items: [
        {
          org_id: 'c1',
          name: 'Robotik Kulübü',
          events: 5,
          participants: { below_threshold: false, count: 200 },
        },
      ],
    },
    pending: { club_claims: 2, offering_approvals: 1 },
  };

  it('tahminler, bölüm adları, küçük grup notu; temsilcide kuyruk bağlantıları', async () => {
    await draw(
      <UniversityStatsView
        stats={stats}
        departments={new Map([['d1', 'Bilgisayar Mühendisliği']])}
        links={{ clubClaims: '/u/talepler', offeringApprovals: '/u/onaylar' }}
      />,
    );
    const students = section(T.university.students.title);
    expect(stat(students, T.university.students.total)).toBe('2.500+');
    expect(stat(students, T.university.students.newInRange)).toBe('< 10');
    expect(stat(students, tr.profile.degreeLevels.bachelor)).toBe('2.000+');
    expect(stat(students, '3. sınıf')).toBe('600+');
    expect(stat(students, 'Bilgisayar Mühendisliği')).toBe('300+');
    expect(stat(students, T.university.students.unknownDepartment)).toBe('50+');
    expect(within(students).getByText(T.university.students.smallGroups)).toBeTruthy();
    const clubs = section(T.university.clubs.title);
    expect(within(clubs).getByRole('row', { name: /Robotik Kulübü/ }).textContent).toMatch(/200\+/);
    const pending = section(T.university.pending.title);
    expect(within(pending).getAllByRole('link', { name: T.university.pending.open })).toHaveLength(
      2,
    );
  });

  it('kariyer merkezinde kuyruk bağlantısı yok', async () => {
    await draw(<UniversityStatsView stats={stats} departments={new Map()} />);
    const pending = section(T.university.pending.title);
    expect(within(pending).queryByRole('link')).toBeNull();
  });
});
