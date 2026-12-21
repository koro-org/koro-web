// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getListClubsMockHandler,
  getListDepartmentsMockHandler,
  getListUniversitiesMockHandler,
} from '@/lib/api/generated/endpoints/directory/directory.msw';
import { getListEventsMockHandler } from '@/lib/api/generated/endpoints/events/events.msw';
import {
  getCountAudienceMockHandler,
  getCountAudienceResponseMock,
  getCreateSegmentMockHandler,
  getCreateSegmentResponseMock,
  getUpdateSegmentMockHandler,
  getUpdateSegmentResponseMock,
} from '@/lib/api/generated/endpoints/outreach/outreach.msw';
import type { ClubCardDTO, EventCardDTO, UniversityCardDTO } from '@/lib/api/generated/model';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { NO_CHOSEN } from '../definition';
import { CreateCompanySegmentForm, EditCompanySegmentForm } from './company-segment-forms';
import { CreateSegmentForm } from './segment-forms';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0190a000-0000-7000-8000-00000000c001';
const SEGMENT = '0190a000-0000-7000-8000-00000000b001';
const E1 = '0190a000-0000-7000-8000-00000000e001';
const E2 = '0190a000-0000-7000-8000-00000000e002';
const U1 = '0190a000-0000-7000-8000-0000000000a1';
const D1 = '0190a000-0000-7000-8000-0000000000d1';
const D2 = '0190a000-0000-7000-8000-0000000000d2';
const C1 = '0190a000-0000-7000-8000-0000000000c1';
const C2 = '0190a000-0000-7000-8000-0000000000c2';

const university = (over: Partial<UniversityCardDTO>): UniversityCardDTO => ({
  city: 'Ankara',
  name: 'Orta Doğu Teknik Üniversitesi',
  org_id: 'org-u',
  type: 'state',
  university_id: U1,
  ...over,
});

const club = (over: Partial<ClubCardDTO>): ClubCardDTO => ({
  category: 'technology',
  claim_status: 'claimed',
  club_id: C1,
  join_policy: 'open',
  member_count: 40,
  membership_private: false,
  name: 'Robotik Kulübü',
  slug: 'robotik',
  university_id: U1,
  ...over,
});

const card = (over: Partial<EventCardDTO>): EventCardDTO => ({
  category: 'career',
  display_timezone: 'Europe/Istanbul',
  ends_at: '2026-10-20T18:00:00Z',
  event_id: E1,
  format: 'in_person',
  org: { kind: 'club', name: 'Kariyer Kulübü', org_id: 'org-2', slug: 'kariyer' },
  registration_mode: 'auto',
  requires_registration: true,
  shareable_by_others: true,
  slug: 'kariyer-gunleri',
  starts_at: '2026-10-20T15:00:00Z',
  status: 'published',
  targetable: true,
  title: 'Kariyer Günleri',
  visibility: 'public',
  ...over,
});

beforeEach(() => {
  navigationMock.router.push.mockClear();
  navigationMock.router.refresh.mockClear();
});

describe('şirketin son kitle tahmini', () => {
  const segment = {
    segment_id: SEGMENT,
    name: 'Son sınıflar',
    definition: { year: [4, 3] },
    count: { below_threshold: false, count: 90 },
    last_counted_at: '2026-12-18T22:30:00Z',
  };
  const recount = () => screen.getByRole('button', { name: 'Yeniden tahmin et' });
  const estimate = () => screen.getByRole('complementary').textContent;

  it('açma, ad değişikliği ve ölçütü geri alma sayım harcamaz, yeni seçim yalnız düğmeyle sayılır', async () => {
    const counted = recorder();
    server.use(
      getCountAudienceMockHandler(async (info) => {
        await counted.record(info);
        return { count: 120, below_threshold: false, dimensions: 1 };
      }),
    );
    renderWithProviders(
      <EditCompanySegmentForm orgId={ORG} segment={segment} chosen={NO_CHOSEN} />,
    );
    const user = userEvent.setup();
    expect(screen.getByText('Son tahmin')).toBeTruthy();
    expect(estimate()).toContain('yaklaşık 90 öğrenci');
    expect(screen.getByText('19 Ara 2026')).toBeTruthy();
    await user.type(screen.getByLabelText('Kitle adı'), ' 2026');
    expect(recount().getAttribute('aria-disabled')).toBe('true');
    await user.click(recount());
    const year = screen.getByLabelText('2. sınıf');
    await user.click(year);
    expect(screen.getByText('Önceki tahmin bu seçime ait değil.')).toBeTruthy();
    expect(estimate()).not.toContain('90 öğrenci');
    expect(screen.queryByText('19 Ara 2026')).toBeNull();
    expect(recount().getAttribute('aria-disabled')).toBeNull();
    await user.click(year);
    expect(estimate()).toContain('yaklaşık 90 öğrenci');
    expect(counted.bodies).toEqual([]);
    await user.click(year);
    await user.click(recount());
    await waitFor(() => expect(estimate()).toContain('yaklaşık 120 öğrenci'));
    expect(screen.queryByText('Son tahmin')).toBeNull();
    await user.click(year);
    expect(estimate()).toContain('yaklaşık 90 öğrenci');
    expect(counted.bodies).toEqual([{ definition: { year: [2, 3, 4] } }]);
  });

  it('eşik altında sayıyı gizler, kota bittiğinde kayıtlı sonuca dönülebilir', async () => {
    server.use(
      problem('post', '/api/v1/orgs/:orgId/audience-counts', { status: 429, code: 'rate_limited' }),
    );
    renderWithProviders(
      <EditCompanySegmentForm
        orgId={ORG}
        segment={{ ...segment, count: { below_threshold: true, count: 7 } }}
        chosen={NO_CHOSEN}
      />,
    );
    expect(estimate()).toContain('10’dan az öğrenci');
    expect(estimate()).not.toContain('7 öğrenci');
    const user = userEvent.setup();
    const year = screen.getByLabelText('2. sınıf');
    await user.click(year);
    await user.click(recount());
    expect(await screen.findByText('Günlük sayım hakkın bitti.')).toBeTruthy();
    await user.click(year);
    expect(estimate()).toContain('10’dan az öğrenci');
    expect(recount().getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText('Günlük sayım hakkın bitti.')).toBeTruthy();
  });
});

describe('şirket segmenti: etkinlik boyutu (WEB-046)', () => {
  it('etkinlik aranır (son bir yıl, en yeni), yalnız hedeflenebilir olan eklenir; yalnız katılanlar gövdeye girer', async () => {
    const created = recorder();
    const searches: URL[] = [];
    server.use(
      getListEventsMockHandler(({ request }) => {
        searches.push(new URL(request.url));
        return {
          items: [card({}), card({ event_id: E2, title: 'Destek Buluşması', targetable: false })],
        };
      }),
      getCreateSegmentMockHandler(async (info) => {
        await created.record(info);
        return { ...getCreateSegmentResponseMock(), segment_id: SEGMENT };
      }),
    );
    renderWithProviders(<CreateCompanySegmentForm orgId={ORG} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Kitle adı'), 'Kariyer adayları');
    await user.click(screen.getByLabelText('3. sınıf'));
    expect(screen.getByText('1/4 ölçüt')).toBeTruthy();
    expect(screen.queryByLabelText('Yalnız giriş yapanlar')).toBeNull();

    await user.type(screen.getByLabelText('Etkinlik ara'), 'kariyer{Enter}');
    const pick = await screen.findByRole('button', {
      name: 'Kariyer Günleri (Kariyer Kulübü) etkinliğini seç',
    });
    expect(searches).toHaveLength(1);
    expect(searches[0]!.searchParams.get('q')).toBe('kariyer');
    expect(searches[0]!.searchParams.get('starts_from')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(searches[0]!.searchParams.get('sort')).toBe('-published_at');
    const sensitive = screen.getByText(/Destek Buluşması/).closest('li')!;
    expect(within(sensitive).queryByRole('button')).toBeNull();
    expect(within(sensitive).getByText(/Hedeflemede kullanılamaz/)).toBeTruthy();
    expect(created.bodies).toHaveLength(0);

    await user.click(pick);
    expect(screen.getByRole('button', { name: 'Kariyer Günleri etkinliğini çıkar' })).toBeTruthy();
    expect(screen.getByText('2/4 ölçüt')).toBeTruthy();
    expect(screen.getByText(/yalnız ticari ileti izni veren öğrenciler sayılır/)).toBeTruthy();
    await user.click(screen.getByLabelText('Yalnız giriş yapanlar'));
    await user.click(screen.getByRole('button', { name: 'Kitle oluştur' }));
    await waitFor(() =>
      expect(navigationMock.router.push).toHaveBeenCalledWith(
        `/sirket/${ORG}/duyurular/kitleler/${SEGMENT}`,
      ),
    );
    expect(created.bodies).toEqual([
      {
        name: 'Kariyer adayları',
        definition: { year: [3], event: [E1], event_attended: true },
      },
    ]);
  });

  it('boyutsuz tanım istemcide durur; kitle sayımı formun tanımıyla', async () => {
    const counted = recorder();
    server.use(
      getCountAudienceMockHandler(async (info) => {
        await counted.record(info);
        return { ...getCountAudienceResponseMock(), count: null, below_threshold: true };
      }),
    );
    renderWithProviders(<CreateCompanySegmentForm orgId={ORG} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Kitle adı'), 'Boş');
    await user.click(screen.getByRole('button', { name: 'Kitle oluştur' }));
    expect((await screen.findAllByText(/En az bir ölçüt seç/)).length).toBeGreaterThan(0);

    await user.click(screen.getByLabelText('1. sınıf'));
    await user.click(screen.getByRole('button', { name: 'Kitle büyüklüğünü tahmin et' }));
    expect(await screen.findByText('10’dan az öğrenci')).toBeTruthy();
    // Tanım değişmeden yeniden sayılmaz (bütçe harcanmaz).
    expect(
      screen.getByRole('button', { name: 'Yeniden tahmin et' }).getAttribute('aria-disabled'),
    ).toBe('true');
    expect(counted.bodies).toEqual([{ definition: { year: [1] } }]);
  });

  it('Go 422 outreach.event_not_targetable çevrili ileti', async () => {
    server.use(
      getListEventsMockHandler(() => ({ items: [card({})] })),
      problem('post', '/api/v1/orgs/:orgId/segments', {
        status: 422,
        code: 'outreach.event_not_targetable',
      }),
    );
    renderWithProviders(<CreateCompanySegmentForm orgId={ORG} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Kitle adı'), 'Etkinlik');
    await user.type(screen.getByLabelText('Etkinlik ara'), 'kariyer{Enter}');
    await user.click(
      await screen.findByRole('button', {
        name: 'Kariyer Günleri (Kariyer Kulübü) etkinliğini seç',
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Kitle oluştur' }));
    expect(await screen.findByText(/Bu etkinlik hedeflemede kullanılamaz/)).toBeTruthy();
    expect(navigationMock.router.push).not.toHaveBeenCalled();
  });

  it('üniversite, bölüm (önce üniversitesi), kulüp seçicileri; hassas kulüp seçilemez (WEB-052)', async () => {
    const created = recorder();
    const deptSearches: URL[] = [];
    const uniSearches: URL[] = [];
    server.use(
      getListUniversitiesMockHandler(({ request }) => {
        uniSearches.push(new URL(request.url));
        return { items: [university({})] };
      }),
      getListDepartmentsMockHandler(({ request }) => {
        deptSearches.push(new URL(request.url));
        return {
          items: [
            {
              department_id: D1,
              name: 'Bilgisayar Mühendisliği',
              degree_level: 'bachelor',
              is_active: true,
              university: {
                university_id: U1,
                org_id: ORG,
                name: 'Orta Doğu Teknik Üniversitesi',
                city: 'Ankara',
              },
            },
          ],
        };
      }),
      getListClubsMockHandler(() => ({
        items: [club({}), club({ club_id: C2, name: 'Destek Grubu', membership_private: true })],
      })),
      getCreateSegmentMockHandler(async (info) => {
        await created.record(info);
        return { ...getCreateSegmentResponseMock(), segment_id: SEGMENT };
      }),
    );
    renderWithProviders(<CreateCompanySegmentForm orgId={ORG} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Kitle adı'), 'Mühendisler');

    await user.type(screen.getByLabelText('Üniversite ara'), 'odtü{Enter}');
    await user.click(
      await screen.findByRole('button', {
        name: 'Orta Doğu Teknik Üniversitesi üniversitesini seç',
      }),
    );
    expect(uniSearches[0]!.searchParams.get('q')).toBe('odtü');
    expect(uniSearches[0]!.searchParams.get('sort')).toBe('name');
    expect(screen.getByText('1/4 ölçüt')).toBeTruthy();

    // Bölüm: önce aramanın üniversitesi (form değeri değil), sonra o üniversitenin bölümleri.
    await user.type(screen.getByLabelText('Bölümün üniversitesini ara'), 'odtü{Enter}');
    await user.click(
      await screen.findByRole('button', {
        name: 'Orta Doğu Teknik Üniversitesi üniversitesinin bölümlerinde ara',
      }),
    );
    expect(screen.getByText('1/4 ölçüt')).toBeTruthy();
    await user.type(screen.getByLabelText('Bölüm ara'), 'bilgisayar{Enter}');
    await user.click(
      await screen.findByRole('button', { name: 'Bilgisayar Mühendisliği bölümünü seç' }),
    );
    expect(deptSearches[0]!.pathname).toBe(`/api/v1/universities/${U1}/departments`);
    const deptChip = screen
      .getByRole('button', { name: 'Bilgisayar Mühendisliği bölümünü çıkar' })
      .closest('li')!;
    expect(deptChip.textContent).toContain(
      'Bilgisayar Mühendisliği · Orta Doğu Teknik Üniversitesi',
    );

    await user.type(screen.getByLabelText('Kulüp ara'), 'kulüp{Enter}');
    await user.click(await screen.findByRole('button', { name: 'Robotik Kulübü kulübünü seç' }));
    const sensitive = screen.getByText(/Destek Grubu/).closest('li')!;
    expect(within(sensitive).queryByRole('button')).toBeNull();
    expect(within(sensitive).getByText(/Hassas kulüp/)).toBeTruthy();
    expect(screen.getByText('3/4 ölçüt')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Kitle oluştur' }));
    await waitFor(() => expect(navigationMock.router.push).toHaveBeenCalled());
    expect(created.bodies).toEqual([
      { name: 'Mühendisler', definition: { uni: [U1], dept: [D1], club: [C1] } },
    ]);
  });

  it('düzenleme: en çok 4 boyut; seçili öğeler adlarıyla, okunamayan işaretli; yalnız değişen tanım If-Match ile gider', async () => {
    const updated = recorder();
    const ifMatch: (string | null)[] = [];
    server.use(
      getUpdateSegmentMockHandler(async (info) => {
        ifMatch.push(info.request.headers.get('if-match'));
        await updated.record(info);
        return {
          ...getUpdateSegmentResponseMock(),
          name: 'Kariyer',
          definition: { uni: [U1], dept: [D1], club: [C2], year: [2] },
          count: { below_threshold: false, count: 160 },
          last_counted_at: '2026-12-19T14:00:00Z',
        };
      }),
    );
    renderWithProviders(
      <EditCompanySegmentForm
        orgId={ORG}
        segment={{
          segment_id: SEGMENT,
          name: 'Kariyer',
          count: { below_threshold: false, count: 90 },
          definition: { uni: [U1], dept: [D1, D2], club: [C2], year: [2], event: [E1, E2] },
        }}
        etag={'"s1"'}
        chosen={{
          uni: [{ value: U1, title: 'ODTÜ', targetable: true }],
          dept: [
            {
              value: D1,
              title: 'Fizik',
              detail: 'Ege Üniversitesi',
              targetable: true,
              closed: true,
            },
            { value: D2, targetable: false },
          ],
          club: [{ value: C2, title: 'Destek Grubu', targetable: false }],
          event: [
            { value: E1, title: 'Kariyer Günleri', detail: 'Kariyer Kulübü', targetable: true },
            { value: E2, targetable: false },
          ],
        }}
      />,
    );
    const user = userEvent.setup();
    expect(screen.getByText('5/4 ölçüt')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'ODTÜ üniversitesini çıkar' })).toBeTruthy();
    // WEB-053: kayıtlı bölüm `getDepartment` adıyla + üniversitesiyle; kapanmış bölüm rozetli, okunamayan işaretli.
    const closedDept = screen.getByText(/Fizik · Ege Üniversitesi/, { selector: 'li > span' });
    expect(within(closedDept).getByText('Kapanmış bölüm')).toBeTruthy();
    const unknownDept = screen.getByText(/Adı gösterilemeyen bölüm/, { selector: 'li > span' });
    expect(within(unknownDept).getByText(/Artık kullanılamıyor/)).toBeTruthy();
    await user.click(
      screen.getByRole('button', { name: 'Adı gösterilemeyen bölüm bölümünü çıkar' }),
    );
    const sensitive = screen.getByText(/Destek Grubu/, { selector: 'li > span' });
    expect(
      within(sensitive).getByText(/Bu kulüp hassas olduğu ya da artık bulunamadığı için/),
    ).toBeTruthy();
    const unknown = screen.getByText(/Bulunamayan etkinlik/, { selector: 'li > span' });
    const warning = within(unknown).getByText(/Artık hedeflemede kullanılamaz/);
    expect(warning.querySelector('svg[aria-hidden="true"]')).toBeTruthy();
    expect(unknown.closest('li')?.classList.contains('bg-warning')).toBe(true);
    expect(sensitive.closest('li')?.classList.contains('bg-koro-mor')).toBe(false);
    expect(closedDept.closest('li')?.classList.contains('bg-koro-mor')).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Kitleyi güncelle' }));
    expect((await screen.findAllByText(/En çok 4 ölçüt/)).length).toBeGreaterThan(0);
    expect(updated.bodies).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Kariyer Günleri etkinliğini çıkar' }));
    await user.click(
      screen.getByRole('button', { name: 'Bulunamayan etkinlik etkinliğini çıkar' }),
    );
    expect(screen.queryByRole('button', { name: /etkinliğini çıkar$/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Kitleyi güncelle' }));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(ifMatch).toEqual(['"s1"']);
    expect(screen.getByRole('complementary').textContent).toContain('yaklaşık 160 öğrenci');
    expect(screen.getByText('19 Ara 2026')).toBeTruthy();
    expect(updated.bodies).toEqual([
      { definition: { uni: [U1], dept: [D1], club: [C2], year: [2] } },
    ]);
  });

  it('kulübün segment formunda etkinlik boyutu yok (tanım sabit: kulübün üyeleri)', () => {
    renderWithProviders(<CreateSegmentForm orgId={ORG} kind="club" definition={{ club: [ORG] }} />);
    expect(screen.queryByText('Etkinlik')).toBeNull();
    expect(screen.queryByLabelText('Etkinlik ara')).toBeNull();
    expect(screen.queryByLabelText('Yalnız giriş yapanlar')).toBeNull();
  });
});

describe('kulüp kategorisi ve değer alt sınırı (WEB-090; BE-203, BE-207)', () => {
  const categoryGroup = () => screen.getByRole('group', { name: /^Kulüp kategorisi/ });

  it('dokuz kategori, hassas kategori ve "Diğer" yok; gövdeye seçenek sırasıyla gider', async () => {
    const created = recorder();
    server.use(
      getCreateSegmentMockHandler(async (info) => {
        await created.record(info);
        return { ...getCreateSegmentResponseMock(), segment_id: SEGMENT };
      }),
    );
    renderWithProviders(<CreateCompanySegmentForm orgId={ORG} />);
    const user = userEvent.setup();
    const group = categoryGroup();
    expect(within(group).getAllByRole('checkbox')).toHaveLength(9);
    for (const hidden of ['İnanç', 'Siyaset', 'Kimlik', 'Diğer']) {
      expect(within(group).queryByLabelText(hidden)).toBeNull();
    }

    await user.type(screen.getByLabelText('Kitle adı'), 'Teknoloji');
    await user.click(within(group).getByLabelText('Kariyer'));
    await user.click(within(group).getByLabelText('Teknoloji'));
    expect(screen.getByText('1/4 ölçüt')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Kitle oluştur' }));
    await waitFor(() => expect(navigationMock.router.push).toHaveBeenCalled());
    expect(created.bodies).toEqual([
      { name: 'Teknoloji', definition: { club_category: ['technology', 'career'] } },
    ]);
  });

  it('kaydetmede alt sınır reddi: konumdaki seçim işaretlenir, sayı gösterilmez', async () => {
    server.use(
      problem('post', '/api/v1/orgs/:orgId/segments', {
        status: 422,
        code: 'outreach.audience_value_too_small',
        errors: [{ location: 'body.definition.year[1]', message: 'x' }],
      }),
    );
    renderWithProviders(<CreateCompanySegmentForm orgId={ORG} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Kitle adı'), 'Sınıflar');
    await user.click(screen.getByLabelText('4. sınıf'));
    await user.click(screen.getByLabelText('2. sınıf'));
    await user.click(screen.getByRole('button', { name: 'Kitle oluştur' }));
    // Gövde sıralı (`year: [2, 4]`): 1. sıra = 4. sınıf.
    const badge = await screen.findByText('Çok az öğrenci');
    expect(badge.closest('label')!.textContent).toContain('4. sınıf');
    expect(screen.getAllByText(/çok az öğrenciye ulaşıyor/).length).toBeGreaterThan(0);
    expect(navigationMock.router.push).not.toHaveBeenCalled();

    // Seçim çıkınca işaret kalkar.
    await user.click(screen.getByLabelText(/4\. sınıf/));
    expect(screen.queryByText('Çok az öğrenci')).toBeNull();
  });

  it('kitle sayımında alt sınır reddi seçici öğesini işaretler; başarılı sayım "yaklaşık"', async () => {
    server.use(
      getListClubsMockHandler(() => ({
        items: [club({}), club({ club_id: C2, name: 'Satranç' })],
      })),
      problem('post', '/api/v1/orgs/:orgId/audience-counts', {
        status: 422,
        code: 'outreach.audience_value_too_small',
        errors: [{ location: 'body.definition.club[1]', message: 'x' }],
      }),
    );
    renderWithProviders(<CreateCompanySegmentForm orgId={ORG} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Kulüp ara'), 'kulüp{Enter}');
    await user.click(await screen.findByRole('button', { name: 'Robotik Kulübü kulübünü seç' }));
    await user.click(screen.getByRole('button', { name: 'Satranç kulübünü seç' }));
    await user.click(screen.getByRole('button', { name: 'Kitle büyüklüğünü tahmin et' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/çok az öğrenciye ulaşıyor/);
    const chip = screen.getByRole('button', { name: 'Satranç kulübünü çıkar' }).closest('li')!;
    expect(within(chip).getByText('Çok az öğrenci')).toBeTruthy();
    const other = screen
      .getByRole('button', { name: 'Robotik Kulübü kulübünü çıkar' })
      .closest('li')!;
    expect(within(other).queryByText('Çok az öğrenci')).toBeNull();

    server.use(
      getCountAudienceMockHandler(() => ({
        ...getCountAudienceResponseMock(),
        count: 150,
        below_threshold: false,
      })),
    );
    await user.click(screen.getByRole('button', { name: 'Kitle büyüklüğünü tahmin et' }));
    expect(
      await screen.findByText(
        (_, el) => el?.tagName === 'P' && el.textContent === 'yaklaşık 150 öğrenci',
      ),
    ).toBeTruthy();
    expect(screen.queryByText('Çok az öğrenci')).toBeNull();
    expect(screen.getByText(/küçük bir sapma eklenir/)).toBeTruthy();
  });

  it('etkinlik seçici en çok 10 (sözleşme)', () => {
    renderWithProviders(<CreateCompanySegmentForm orgId={ORG} />);
    expect(screen.getByText(/En çok 10 etkinlik/)).toBeTruthy();
  });

  it('kulübün segment formunda kulüp kategorisi yok', () => {
    renderWithProviders(<CreateSegmentForm orgId={ORG} kind="club" definition={{ club: [ORG] }} />);
    expect(screen.queryByText('Kulüp kategorisi')).toBeNull();
  });
});
