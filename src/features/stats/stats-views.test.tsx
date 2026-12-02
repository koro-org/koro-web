// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { OrgContext } from '@/features/org/server/context';
import type {
  ClubStats,
  CompanySponsorshipDTO,
  CompanyStats,
  UniversityStats,
} from '@/lib/api/generated/model';
import tr from '@/messages/tr.json';
import { orgPanelPaths } from '@/lib/routes';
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

describe('aralık seçici ve süzgeçler', () => {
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

  it('süzgeçler aynı GET formunda: adresteki adlar, seçili değer, alanda ret nedeni, aralığı koruyan temizleme', async () => {
    await draw(
      <StatsRangeForm
        id="r"
        path="/sirket/x"
        range={RANGE}
        today="2026-11-01"
        invalid={false}
        filters={{
          note: 'not',
          rangeQuery: { from: '2026-10-03' },
          active: true,
          fields: [
            {
              key: 'university_id',
              label: T.filters.university,
              options: [{ value: 'u1', label: 'ODTÜ' }],
              value: 'u1',
            },
            {
              key: 'department_id',
              label: T.filters.department,
              options: [],
              unavailable: T.filters.departmentNeedsUniversity,
              rejected: 'needsUniversity',
            },
            {
              key: 'class_year',
              label: T.filters.classYear,
              options: [{ value: '3', label: '3. sınıf' }],
              rejected: 'invalid',
            },
          ],
        }}
      />,
    );
    const form = screen.getByRole('form', { name: T.range.label });
    const uni = within(form).getByLabelText(T.filters.university) as HTMLSelectElement;
    expect(uni.name).toBe('universite');
    expect(uni.value).toBe('u1');
    const year = within(form).getByLabelText(T.filters.classYear) as HTMLSelectElement;
    expect(year.name).toBe('sinif');
    expect(year.value).toBe('');
    expect(year.getAttribute('aria-invalid')).toBe('true');
    expect(within(form).getByText(T.filters.rejected.invalid)).toBeTruthy();
    expect(within(form).queryByRole('combobox', { name: T.filters.department })).toBeNull();
    expect(within(form).getByText(T.filters.rejected.needsUniversity)).toBeTruthy();
    expect(screen.getByRole('link', { name: T.filters.clear }).getAttribute('href')).toBe(
      '/sirket/x?baslangic=2026-10-03',
    );
  });

  it('şirket süzgeçlerinde kulüp kategorisi (WEB-090, BE-207): dokuz seçenek kulüp etiketleriyle, adreste "kategori"', async () => {
    const { companyFilterSet } = await import('./server/panel-filters');
    const filters = await companyFilterSet(
      { filters: { query: {}, rejected: {} }, universities: [] },
      { applied: { club_category: 'career' }, rejected: {} },
      { query: {}, invalid: false },
    );
    await draw(
      <StatsRangeForm
        id="r"
        path="/sirket/x"
        range={RANGE}
        today="2026-11-01"
        invalid={false}
        filters={filters}
      />,
    );
    const select = screen.getByLabelText(T.filters.clubCategory) as HTMLSelectElement;
    expect(select.name).toBe('kategori');
    expect(select.value).toBe('career');
    const labels = Array.from(select.options).map((o) => o.textContent);
    expect(labels).toContain(tr.clubs.categories.technology);
    for (const hidden of ['religious', 'political', 'identity', 'other'] as const) {
      expect(labels).not.toContain(tr.clubs.categories[hidden]);
    }
    expect(select.options).toHaveLength(10);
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
    expect(within(events).queryByRole('note')).toBeNull();
    expect(
      within(sponsorship).queryByRole('link', { name: T.club.sponsorship.eventSalesLink }),
    ).toBeNull();

    // WEB-085: etkinlik seçiliyken yalnız etkinlik kartında not (etkinliğin adıyla).
    document.body.innerHTML = '';
    await draw(<ClubStatsView stats={stats} ctx={ctx('club')} eventId="e1" />);
    expect(within(section(T.club.events.title)).getByRole('note').textContent).toBe(
      'Yalnız “Robot Yarışması” etkinliğinin sayıları gösteriliyor.',
    );
    expect(within(section(T.club.members.title)).queryByRole('note')).toBeNull();
    // BE-199 (WEB-086): seçili etkinliğin satışlarına bağlantı.
    expect(
      within(section(T.club.sponsorship.title))
        .getByRole('link', { name: T.club.sponsorship.eventSalesLink })
        .getAttribute('href'),
    ).toBe(`/kulup/${ORG}/satislar?etkinlik=e1`);
  });
});

const NO_SPONSORSHIP: CompanySponsorshipDTO = {
  orders: 0,
  by_status: [],
  lines: 0,
  by_fulfillment: [],
  delivered: 0,
  awaiting_confirmation: 0,
  event_count: 0,
  events: [],
};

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
      sponsorship: NO_SPONSORSHIP,
    };
    await draw(<CompanyStatsView stats={stats} ctx={ctx('company')} />);
    const audience = section(T.company.audience.title);
    // Segment tahmini yaklaşık (BE-203 sapma): "≈ 150", "en az" değil; dağıtım sayaçları "N+".
    expect(within(audience).getByRole('row', { name: /Bilgisayar 3\. sınıf/ }).textContent).toMatch(
      /≈ 150/,
    );
    expect(within(audience).getByText(T.estimate.audienceNote)).toBeTruthy();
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
    // Sponsorluk yok: boş durum + teklif kataloğu bağlantısı.
    const sponsorship = section(T.company.sponsorship.title);
    expect(within(sponsorship).getByText(T.company.sponsorship.empty)).toBeTruthy();
    expect(
      within(sponsorship)
        .getByRole('link', { name: T.company.sponsorship.offeringsLink })
        .getAttribute('href'),
    ).toBe(`/sirket/${ORG}/teklifler`);
    // Süzgeçsizken not yok.
    expect(within(audience).queryByRole('note')).toBeNull();
  });

  const base: CompanyStats = {
    range: RANGE,
    audience: { active_segments: 0, segments: [] },
    posts: { published: 0, targeted: 0, likes: 0, saves: 0 },
    dispatches: {
      count: 1,
      by_status: [],
      eligible: { below_threshold: true, count: null },
      sent: { below_threshold: false, count: 40 },
    },
    contact_requests: { sent: 0, by_status: [], acceptance_rate: null },
    package: [],
    sponsorship: NO_SPONSORSHIP,
  };

  it('sponsorluk sonuçları: durumlar, teslim, etkinlik satırları, kanıt, yuvarlanmış katılım, ilk 50 notu', async () => {
    const S = T.company.sponsorship;
    await draw(
      <CompanyStatsView
        ctx={ctx('company')}
        stats={{
          ...base,
          sponsorship: {
            orders: 3,
            by_status: [{ key: 'completed', count: 3 }],
            lines: 4,
            by_fulfillment: [
              { key: 'fulfilled', count: 3 },
              { key: 'marked', count: 1 },
            ],
            delivered: 3,
            awaiting_confirmation: 1,
            event_count: 51,
            events: [
              {
                event_id: 'e1',
                title: 'Kariyer Günü',
                starts_at: '2026-10-20T10:00:00Z',
                status: 'completed',
                held: true,
                organizer_org_id: 'c1',
                organizer_name: 'Robotik Kulübü',
                organizer_kind: 'club',
                orders: 2,
                order_statuses: [{ key: 'completed', count: 2 }],
                lines: 3,
                by_fulfillment: [{ key: 'fulfilled', count: 3 }],
                delivered: 3,
                has_evidence: true,
                evidence_attached: 2,
                evidence_rejected: 1,
                last_ordered_at: '2026-10-01T10:00:00Z',
                participation: {
                  registered: { below_threshold: false, count: 120 },
                  checked_in: { below_threshold: true, count: null },
                },
              },
              {
                event_id: 'e2',
                title: '',
                held: false,
                organizer_org_id: 'c1',
                organizer_name: 'Robotik Kulübü',
                organizer_kind: 'club',
                orders: 1,
                order_statuses: [],
                lines: 1,
                by_fulfillment: [{ key: 'pending', count: 1 }],
                delivered: 0,
                has_evidence: false,
                evidence_attached: 0,
                evidence_rejected: 0,
                last_ordered_at: '2026-10-02T10:00:00Z',
                participation: null,
              },
            ],
          },
        }}
      />,
    );
    const sp = section(S.title);
    expect(stat(sp, S.orders)).toBe('3');
    expect(stat(sp, S.awaitingConfirmation)).toBe('1');
    expect(stat(sp, tr.purchases.orderStatuses.completed)).toBe('3');
    expect(stat(sp, tr.purchases.order.fulfillment.marked)).toBe('1');
    expect(within(sp).getByRole('note').textContent).toBe(
      'İlk 2 etkinlik gösteriliyor (toplam 51).',
    );
    const held = within(sp).getByRole('row', { name: /Kariyer Günü/ });
    expect(held.textContent).toMatch(/3 \/ 3 teslim/);
    expect(held.textContent).toMatch(/Kayıt: 120\+/);
    expect(held.textContent).toMatch(/Katılan: yeterli veri yok \(10'dan az\)/);
    expect(held.textContent).toMatch(/1 kanıt güvenlik taramasında reddedildi/);
    expect(within(held).getByText(S.evidenceYes)).toBeTruthy();
    // BE-199 (WEB-086): satır o etkinliğin siparişlerine bağlanır; bağlantı adı etkinliği söyler.
    expect(
      within(held)
        .getByRole('link', { name: 'Kariyer Günü: siparişleri gör' })
        .getAttribute('href'),
    ).toBe(`/sirket/${ORG}/siparisler?etkinlik=e1`);
    const unread = within(sp).getByRole('row', { name: new RegExp(S.unreadable) });
    expect(within(unread).getByText(S.noParticipation)).toBeTruthy();
    expect(within(unread).getByText(S.evidenceNo)).toBeTruthy();
    expect(
      within(unread).getByRole('link', { name: `${S.unreadable}: siparişleri gör` }),
    ).toBeTruthy();
    // Tutar yok.
    expect(sp.textContent).not.toMatch(/₺|TL/);
  });

  it('süzgeçli kitle ve dağıtım kartı: not, eşik altı "yeterli veri yok", boş segment metni', async () => {
    await draw(<CompanyStatsView ctx={ctx('company')} stats={base} filtered />);
    const audience = section(T.company.audience.title);
    expect(within(audience).getByRole('note').textContent).toBe(T.filters.filteredCard);
    expect(within(audience).getByText(T.company.audience.noneFiltered)).toBeTruthy();
    const dispatches = section(T.company.dispatches.title);
    expect(stat(dispatches, T.company.dispatches.eligible)).toBe(T.filters.notEnough);
    expect(stat(dispatches, T.company.dispatches.sent)).toBe('40+');
    expect(within(section(T.company.posts.title)).queryByRole('note')).toBeNull();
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
      by_faculty: [{ key: 'f1', count: 900 }],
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
        faculties={new Map([['f1', 'Mühendislik Fakültesi']])}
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
    expect(stat(students, 'Mühendislik Fakültesi')).toBe('900+');
    expect(within(students).getByText(T.university.students.smallGroups)).toBeTruthy();
    const clubs = section(T.university.clubs.title);
    expect(within(clubs).getByRole('row', { name: /Robotik Kulübü/ }).textContent).toMatch(/200\+/);
    const pending = section(T.university.pending.title);
    expect(within(pending).getAllByRole('link', { name: T.university.pending.open })).toHaveLength(
      2,
    );
  });

  it('süzgeçli öğrenci kartı: not, eşik altı ve boş kırılım "yeterli veri yok"; kulüp kartı aynı', async () => {
    await draw(
      <UniversityStatsView
        stats={{
          ...stats,
          students: { ...stats.students, by_class_year: [], by_faculty: [] },
        }}
        departments={new Map()}
        filtered={{ students: true, clubs: false }}
      />,
    );
    const students = section(T.university.students.title);
    expect(within(students).getByRole('note').textContent).toBe(T.filters.filteredCard);
    expect(stat(students, T.university.students.newInRange)).toBe(T.filters.notEnough);
    expect(within(students).getAllByText(T.filters.notEnoughGroups)).toHaveLength(2);
    expect(within(section(T.university.clubs.title)).queryByRole('note')).toBeNull();
  });

  it('kariyer merkezinde kuyruk bağlantısı yok', async () => {
    await draw(<UniversityStatsView stats={stats} departments={new Map()} />);
    const pending = section(T.university.pending.title);
    expect(within(pending).queryByRole('link')).toBeNull();
  });
});
