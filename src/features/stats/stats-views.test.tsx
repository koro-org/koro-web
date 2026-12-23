// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { OrgContext } from '@/features/org/server/context';
import type { ClubStats, UniversityStats } from '@/lib/api/generated/model';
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
const { UniversityPending, UniversityStatsView } = await import('./components/university-stats');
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

function ctx(kind: 'club'): OrgContext {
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
    expect(screen.getByText(T.range.hint)).toBeTruthy();
    expect(screen.queryByText(T.range.hintMonths)).toBeNull();
  });

  it('dönem takvim ayıyla yanıtlanıyorsa açıklama bunu söyler', async () => {
    await draw(
      <StatsRangeForm
        id="r"
        path="/universite/x"
        range={RANGE}
        today="2026-11-01"
        invalid={false}
        wholeMonths
      />,
    );
    expect(
      screen.getByText(
        'Sayılar takvim ayı olarak gösterilir. Seçtiğin günlerin ayları bütün olarak alınır.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText(T.range.hint)).toBeNull();
  });

  it('süzgeçler aynı GET formunda: adresteki adlar, seçili değer, alanda ret nedeni, aralığı koruyan temizleme', async () => {
    await draw(
      <StatsRangeForm
        id="r"
        path="/universite/x"
        range={RANGE}
        today="2026-11-01"
        invalid={false}
        filters={{
          note: 'not',
          rangeQuery: { from: '2026-10-03' },
          active: true,
          fields: [
            {
              key: 'faculty_id',
              label: T.filters.faculty,
              options: [{ value: 'f1', label: 'Mühendislik' }],
              value: 'f1',
            },
            {
              key: 'department_id',
              label: T.filters.department,
              options: [],
              unavailable: T.filters.optionsUnavailable,
              rejected: 'conflict',
            },
            {
              key: 'club_id',
              label: T.filters.club,
              options: [{ value: 'k1', label: 'Robotik' }],
              rejected: 'invalid',
            },
          ],
        }}
      />,
    );
    const form = screen.getByRole('form', { name: T.range.label });
    const faculty = within(form).getByLabelText(T.filters.faculty) as HTMLSelectElement;
    expect(faculty.name).toBe('fakulte');
    expect(faculty.value).toBe('f1');
    const club = within(form).getByLabelText(T.filters.club) as HTMLSelectElement;
    expect(club.name).toBe('kulup');
    expect(club.value).toBe('');
    expect(club.getAttribute('aria-invalid')).toBe('true');
    expect(within(form).getByText(T.filters.rejected.invalid)).toBeTruthy();
    expect(within(form).queryByRole('combobox', { name: T.filters.department })).toBeNull();
    expect(within(form).getByText(T.filters.rejected.conflict)).toBeTruthy();
    expect(screen.getByRole('link', { name: T.filters.clear }).getAttribute('href')).toBe(
      '/universite/x?baslangic=2026-10-03',
    );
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
        monthly: [
          { month: '2026-09', joined: 4, left: 0 },
          { month: '2026-10', joined: 11, left: 5 },
        ],
      },
      events: {
        count: 2,
        cancelled: 0,
        registered: 80,
        checked_in: 60,
        no_show: 20,
        attendance_registered: 80,
        attendance_checked_in: 60,
        attendance_rate: 0.75,
        partial: false,
        items: [
          {
            event_id: 'e1',
            title: 'Robot Yarışması',
            starts_at: '2026-10-20T10:00:00Z',
            ends_at: '2026-10-20T12:00:00Z',
            checkin_enabled: true,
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
            ends_at: '2026-12-01T12:00:00Z',
            checkin_enabled: true,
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
    // Ay ay grafik (WEB-202); ayrılanlar isteyene açılan tabloda.
    const monthly = within(members).getByRole('figure', { name: tr.club.home.uyelik.grafik });
    expect(
      within(monthly)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Eylül4', 'Ekim11']);
    expect(within(members).getByRole('group').tagName).toBe('DETAILS');
    const october = within(members).getByRole('row', { name: /^Ekim/, hidden: true });
    expect([...october.children].map((el) => el.textContent)).toEqual(['Ekim', '11', '5']);
    const events = section(T.club.events.title);
    const held = within(events).getByRole('row', { name: /Robot Yarışması/ });
    expect(within(held).getByText('%75')).toBeTruthy();
    const upcoming = within(events).getByRole('row', { name: /Kodlama Atölyesi/ });
    expect(within(upcoming).getByText(T.club.events.notHeld)).toBeTruthy();
    expect(within(events).getByRole('link', { name: 'Robot Yarışması' }).getAttribute('href')).toBe(
      `/kulup/${ORG}/etkinlikler/e1`,
    );
    expect(within(events).getByText('80 kayıttan 60 kişi geldi')).toBeTruthy();
    const sponsorship = section(T.club.sponsorship.title);
    expect(stat(sponsorship, tr.sales.orderStatuses.paid)).toBe('4');
    expect(within(events).queryByRole('note')).toBeNull();
    expect(
      within(sponsorship).queryByRole('link', { name: T.club.sponsorship.eventSalesLink }),
    ).toBeNull();

    // Girişte okutma kullanılmayan etkinlik (BE-291): oranın yerinde "Girişte bilet okutulmadı", hem satırda hem özette.
    document.body.innerHTML = '';
    const [first] = stats.events.items;
    await draw(
      <ClubStatsView
        stats={{
          ...stats,
          events: {
            ...stats.events,
            attendance_registered: 0,
            attendance_checked_in: 0,
            attendance_rate: null,
            items: [{ ...first!, checkin_enabled: false, checked_in: 0, attendance_rate: null }],
          },
        }}
        ctx={ctx('club')}
      />,
    );
    expect(
      within(section(T.club.events.title)).getAllByText(T.club.events.notScanned),
    ).toHaveLength(2);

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

    // BE-295: üyesi olmadığı kulüpte Koro ekibine hep aynı cümle; kulübün yöneticisine yok.
    const note = tr.club.home.hassasKategori;
    expect(screen.queryByText(note)).toBeNull();
    document.body.innerHTML = '';
    await draw(
      <ClubStatsView
        stats={stats}
        ctx={{ ...ctx('club'), role: undefined, platformAdmin: true }}
      />,
    );
    expect(within(section(T.club.events.title)).getByText(note)).toBeTruthy();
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

  it('tahminler, bölüm adları, küçük grup notu ve tüm kulüplerin dönemi', async () => {
    await draw(
      <UniversityStatsView
        stats={stats}
        departments={new Map([['d1', 'Bilgisayar Mühendisliği']])}
        faculties={new Map([['f1', 'Mühendislik Fakültesi']])}
      />,
    );
    const students = section(T.university.students.title);
    expect(stat(students, T.university.students.total)).toBe('2.500+');
    expect(stat(students, T.university.students.newInRange)).toBe('20’den az');
    expect(stat(students, tr.profile.degreeLevels.bachelor)).toBe('2.000+');
    expect(stat(students, '3. sınıf')).toBe('600+');
    expect(stat(students, 'Bilgisayar Mühendisliği')).toBe('300+');
    expect(stat(students, T.university.students.unknownDepartment)).toBe('50+');
    expect(stat(students, 'Mühendislik Fakültesi')).toBe('900+');
    expect(within(students).getByText(T.university.students.smallGroups)).toBeTruthy();
    const clubs = section(T.university.clubs.title);
    expect(within(clubs).getByRole('row', { name: /Robotik Kulübü/ }).textContent).toMatch(/200\+/);
    expect(within(clubs).getByRole('heading', { name: 'Üniversite geneli' })).toBeTruthy();
    expect(
      within(clubs).getByRole('heading', { name: 'Tüm kulüpler · 3 Eki 2026 – 1 Kas 2026' }),
    ).toBeTruthy();
  });

  it.each([
    { filtered: false, total: '< 10', period: '20’den az' },
    {
      filtered: true,
      total: 'Yeterli veri yok (10’dan az)',
      period: 'Yeterli veri yok (20’den az)',
    },
  ])(
    'sayı yokken toplam "10’dan az", dönem sayıları "20’den az" (filtre: $filtered)',
    async ({ filtered, total, period }) => {
      const none = { below_threshold: true, count: null };
      await draw(
        <UniversityStatsView
          stats={{
            ...stats,
            students: { ...stats.students, total: none, new_in_range: none },
            clubs: {
              ...stats.clubs,
              participants: none,
              items: [{ org_id: 'c1', name: 'Robotik Kulübü', events: 1, participants: none }],
            },
          }}
          departments={new Map()}
          filtered={{ students: filtered, clubs: filtered }}
        />,
      );
      const students = section(T.university.students.title);
      expect(stat(students, T.university.students.total)).toBe(total);
      expect(stat(students, T.university.students.newInRange)).toBe(period);
      const clubs = section(T.university.clubs.title);
      expect(
        within(clubs).getByText(T.university.clubs.participants, { selector: 'dt' })
          .nextElementSibling?.textContent,
      ).toBe(period);
      const row = within(clubs).getByRole('row', { name: /Robotik Kulübü/ });
      expect(row.lastElementChild?.textContent).toContain(period);
    },
  );

  it('kulüp seçimi toplamları değiştirmez, etkinlik yokken katılımcı tahmini göstermez', async () => {
    await draw(
      <UniversityStatsView
        stats={{
          ...stats,
          clubs: {
            ...stats.clubs,
            active_in_range: 0,
            events_in_range: 0,
            items: [],
            participants: { below_threshold: true, count: null },
          },
        }}
        departments={new Map()}
        filtered={{ students: false, clubs: true }}
        clubName="Robotik Kulübü"
      />,
    );
    const clubs = section(T.university.clubs.title);
    const scope = within(clubs);
    const headings = scope.getAllByRole('heading', { level: 3 });
    expect(headings.map((h) => h.textContent)).toEqual([
      'Üniversite geneli',
      'Robotik Kulübü · 3 Eki 2026 – 1 Kas 2026',
    ]);
    expect(stat(clubs, T.university.clubs.total)).toBe('40');
    expect(stat(clubs, T.university.clubs.claimed)).toBe('30');
    expect(stat(clubs, T.university.clubs.eventsInRange)).toBe('0');
    expect(scope.getByText(T.university.clubs.noEvents)).toBeTruthy();
    expect(scope.queryByText(T.university.clubs.participants)).toBeNull();
    expect(scope.queryByText(T.filters.notEnough)).toBeNull();
  });

  it('etkinlik varsa küçük grup sıfır sayılmaz, bilinmeyen kulüp adı da uydurulmaz', async () => {
    await draw(
      <UniversityStatsView
        stats={{
          ...stats,
          clubs: {
            ...stats.clubs,
            participants: { below_threshold: true, count: null },
            items: [],
          },
        }}
        departments={new Map()}
        filtered={{ students: false, clubs: true }}
      />,
    );
    const clubs = section(T.university.clubs.title);
    expect(within(clubs).getByRole('heading', { name: /^Seçili kulüp ·/ })).toBeTruthy();
    expect(stat(clubs, T.university.clubs.participants)).toBe(T.filters.notEnoughPeriod);
    expect(within(clubs).queryByText(T.university.clubs.noEvents)).toBeNull();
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
    expect(stat(students, T.university.students.newInRange)).toBe(T.filters.notEnoughPeriod);
    expect(within(students).getAllByText(T.filters.notEnoughGroups)).toHaveLength(2);
    expect(within(section(T.university.clubs.title)).queryByRole('note')).toBeNull();
  });

  it('kariyer merkezinde kuyruk bağlantısı yok', async () => {
    await draw(<UniversityPending pending={stats.pending} />);
    const pending = section(T.university.pending.title);
    expect(within(pending).queryByRole('link')).toBeNull();
    expect(within(pending).getByText('2')).toBeTruthy();
  });
});
