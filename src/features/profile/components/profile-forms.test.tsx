// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getUpdateMeMockHandler } from '@/lib/api/generated/endpoints/identity/identity.msw';
import {
  getCreateMyExperienceMockHandler,
  getPutMyLanguagesMockHandler,
  getPutMySkillsMockHandler,
  getUpdateMyStudentProfileMockHandler,
} from '@/lib/api/generated/endpoints/students/students.msw';
import type { MeDTO, StudentProfileSelfDTO } from '@/lib/api/generated/model';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { AccountForm } from './account-form';
import { Experiences } from './experiences';
import { LanguagesForm } from './languages-form';
import { SkillsForm } from './skills-form';
import { StudentProfileForm } from './student-profile-form';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

beforeEach(() => navigationMock.router.refresh.mockReset());

const profile: StudentProfileSelfDTO = {
  user_id: '0190a000-0000-7000-8000-000000000101',
  university: { university_id: '0190a000-0000-7000-8000-000000000201', name: 'Örnek Üniversitesi' },
  status: 'active',
  degree_level: 'bachelor',
  headline: 'Bilgisayar mühendisliği öğrencisi',
  about: 'Eski metin',
  city: 'Ankara',
  class_year: 2,
  department: { department_id: '0190a000-0000-7000-8000-000000000301', name: 'Bilgisayar Müh.' },
  completed_sections: [],
  total_sections: 5,
  cvs: [],
  interests: [],
  experiences: [],
  languages: [{ language_code: 'en', level: 'B2' }],
  skills: [{ skill_id: '0190a000-0000-7000-8000-000000000401', name: 'Go', level: 3 }],
  privacy: {
    discoverable: false,
    show_clubs_on_grant: false,
    show_contact_on_grant: false,
    activity_ranking_choice: 'default',
    recommendation_choice: 'default',
  },
};

const departments = [
  {
    departmentId: '0190a000-0000-7000-8000-000000000301',
    name: 'Bilgisayar Müh.',
    degreeLevel: 'bachelor',
  },
  {
    departmentId: '0190a000-0000-7000-8000-000000000302',
    name: 'Yazılım (YL)',
    degreeLevel: 'master',
  },
];

describe('AccountForm', () => {
  const account = {
    first_name: 'Deniz',
    last_name: 'Örnek',
    locale: 'tr-TR',
    birth_date: '2004-05-17',
    signup_persona: 'student',
    student: { status: 'verified' },
  } satisfies Parameters<typeof AccountForm>[0]['me'];

  it('yalnız değişen alan gönderilir; kaydet çubuğu değişiklikte belirir, kaydedilince kalkar (A12)', async () => {
    const calls = recorder();
    const me = { first_name: 'Deniz', last_name: 'Örnek', locale: 'tr-TR' } as MeDTO;
    server.use(getUpdateMeMockHandler(async (info) => (await calls.record(info), me)));
    renderWithProviders(<AccountForm me={account} />);
    // Dil ayrı kart (D7); form temizken gönder düğmesi yok.
    expect(screen.getByRole('region', { name: 'Dil' })).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Kaydedilmemiş değişiklik' })).toBeNull();
    const user = userEvent.setup();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Dil' }), 'en-US');
    const bar = screen.getByRole('group', { name: 'Kaydedilmemiş değişiklik' });
    expect(bar.textContent).toContain('Kaydedilmemiş değişiklik var.');
    await user.click(screen.getByRole('button', { name: 'Bilgilerimi güncelle' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Kaydedildi.'));
    expect(calls.bodies).toEqual([{ locale: 'en-US' }]);
    expect(navigationMock.router.refresh).toHaveBeenCalled();
    expect(screen.queryByRole('group', { name: 'Kaydedilmemiş değişiklik' })).toBeNull();
    // Yeni değişiklik: iki çelişen ileti yok; vazgeçince "Kaydedildi." geri gelmez (WEB-136).
    await user.type(screen.getByLabelText('Ad'), 'z');
    expect(screen.getByRole('group', { name: 'Kaydedilmemiş değişiklik' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('');
    await user.click(screen.getByRole('button', { name: 'Vazgeç' }));
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('Vazgeç formu kayıtlı hâline döndürür, istek atmaz', async () => {
    const calls = recorder();
    server.use(getUpdateMeMockHandler(async (info) => (await calls.record(info), {} as MeDTO)));
    renderWithProviders(<AccountForm me={account} />);
    const user = userEvent.setup();
    const name = screen.getByLabelText('Ad');
    await user.clear(name);
    await user.type(name, 'Ece');
    await user.click(screen.getByRole('button', { name: 'Vazgeç' }));
    expect((name as HTMLInputElement).value).toBe('Deniz');
    expect(screen.queryByRole('group', { name: 'Kaydedilmemiş değişiklik' })).toBeNull();
    expect(calls.bodies).toEqual([]);
  });

  it('kayıtlı doğum tarihi salt okunur; düzeltme kişisel veri başvurusuyla (BE-202)', () => {
    renderWithProviders(<AccountForm me={account} />);
    expect(screen.queryByLabelText('Doğum tarihi')).toBeNull();
    expect(screen.getByText('17 Mayıs 2004').getAttribute('datetime')).toBe('2004-05-17');
    expect(screen.getByRole('link', { name: 'KVKK talebi' }).getAttribute('href')).toBe(
      '/ayarlar/kvkk',
    );
  });

  it('tarih yokken öğrencide isteğe bağlı alan: boşsa gönderilmez, doluysa bir kez gider', async () => {
    const calls = recorder();
    server.use(getUpdateMeMockHandler(async (info) => (await calls.record(info), {} as MeDTO)));
    renderWithProviders(<AccountForm me={{ ...account, birth_date: undefined }} />);
    const field = screen.getByLabelText('Doğum tarihi');
    expect(field.hasAttribute('required')).toBe(false);
    const user = userEvent.setup();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Dil' }), 'en-US');
    await user.click(screen.getByRole('button', { name: 'Bilgilerimi güncelle' }));
    await waitFor(() => expect(calls.bodies).toEqual([{ locale: 'en-US' }]));
    await user.type(field, '2004-05-17');
    await user.click(screen.getByRole('button', { name: 'Bilgilerimi güncelle' }));
    await waitFor(() => expect(calls.bodies).toHaveLength(2));
    expect(calls.bodies[1]).toEqual({ birth_date: '2004-05-17' });
  });

  it('Go tarihi kilitli derse (409) ileti form düzeyinde', async () => {
    server.use(problem('patch', '/api/v1/me', { code: 'identity.birth_date_locked', status: 409 }));
    renderWithProviders(<AccountForm me={{ ...account, birth_date: undefined }} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Doğum tarihi'), '2004-05-17');
    await user.click(screen.getByRole('button', { name: 'Bilgilerimi güncelle' }));
    expect((await screen.findByRole('alert')).textContent).toContain('değiştirilemez');
    expect(navigationMock.router.refresh).not.toHaveBeenCalled();
  });

  it('öğrenci olmayan hesaptan doğum tarihi istenmez', () => {
    renderWithProviders(
      <AccountForm
        me={{
          ...account,
          birth_date: undefined,
          signup_persona: 'company',
          student: { status: 'none' },
        }}
      />,
    );
    expect(screen.queryByLabelText('Doğum tarihi')).toBeNull();
    expect(screen.queryByText(/Doğum tarihi/)).toBeNull();
  });
});

describe('StudentProfileForm', () => {
  it('kısmi güncelleme: boş metin temizler, sınıf sayıya çevrilir; bölümler düzeye göre süzülür', async () => {
    const calls = recorder();
    server.use(
      getUpdateMyStudentProfileMockHandler(async (info) => (await calls.record(info), profile)),
    );
    renderWithProviders(<StudentProfileForm profile={profile} departments={departments} />);
    const user = userEvent.setup();
    const department = screen.getByLabelText('Bölüm');
    expect(within(department).queryByRole('option', { name: 'Yazılım (YL)' })).toBeNull();

    await user.clear(screen.getByLabelText('Hakkımda'));
    await user.selectOptions(screen.getByLabelText('Sınıf'), '3');
    await user.click(screen.getByRole('button', { name: 'Profili güncelle' }));
    await waitFor(() => expect(calls.bodies).toHaveLength(1));
    expect(calls.bodies).toEqual([{ about: '', class_year: 3 }]);
  });

  it('bilinmeyen bölüm: Go’nun iletisi', async () => {
    server.use(
      problem('patch', '/api/v1/me/student-profile', {
        code: 'students.unknown_department',
        status: 422,
      }),
    );
    renderWithProviders(<StudentProfileForm profile={profile} departments={departments} />);
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText('Bölüm'), '');
    await user.click(screen.getByRole('button', { name: 'Profili güncelle' }));
    expect((await screen.findByRole('alert')).textContent).toContain('bölüm üniversitende');
  });
});

describe('Experiences', () => {
  it('ekleme: boş isteğe bağlı alanlar gönderilmez (devam ediyor)', async () => {
    const calls = recorder();
    server.use(
      getCreateMyExperienceMockHandler(async (info) => {
        await calls.record(info);
        return {
          experience_id: '0190a000-0000-7000-8000-000000000501',
          kind: 'internship',
          title: 'Stajyer',
          start_month: '2026-06',
        };
      }),
    );
    renderWithProviders(<Experiences items={[]} />);
    const user = userEvent.setup();
    const add = screen.getByRole('heading', { name: 'Deneyim ekle' }).closest('section')!;
    await user.type(within(add).getByLabelText('Unvan'), 'Stajyer');
    // `type="month"` girdisi: jsdom yalnız geçerli tam değeri kabul eder (harf harf yazım ara değerleri siler).
    fireEvent.change(within(add).getByLabelText('Başlangıç'), { target: { value: '2026-06' } });
    await user.click(within(add).getByRole('button', { name: 'Ekle' }));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(calls.bodies).toEqual([
      { kind: 'internship', title: 'Stajyer', start_month: '2026-06' },
    ]);
  });
});

describe('LanguagesForm / SkillsForm', () => {
  it('diller listesi bütünüyle gönderilir', async () => {
    const calls = recorder();
    server.use(
      getPutMyLanguagesMockHandler(async (info) => (await calls.record(info), { items: [] })),
    );
    renderWithProviders(<LanguagesForm items={profile.languages} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Dil ekle' }));
    await user.selectOptions(screen.getByLabelText('2. dil'), 'de');
    await user.selectOptions(screen.getByLabelText('2. dilin düzeyi'), 'A2');
    await user.click(screen.getByRole('button', { name: 'Dilleri kaydet' }));
    await waitFor(() => expect(calls.bodies).toHaveLength(1));
    expect(calls.bodies).toEqual([
      {
        items: [
          { language_code: 'en', level: 'B2' },
          { language_code: 'de', level: 'A2' },
        ],
      },
    ]);
  });

  it('beceri katalogdan eklenir; düzey isteğe bağlı', async () => {
    const calls = recorder();
    server.use(
      getPutMySkillsMockHandler(async (info) => (await calls.record(info), { items: [] })),
    );
    const catalog = [
      {
        skillId: '0190a000-0000-7000-8000-000000000401',
        name: 'SQL',
        category: 'technical' as const,
      },
      { skillId: '0190a000-0000-7000-8000-000000000402', name: 'Figma', category: 'tool' as const },
    ];
    renderWithProviders(<SkillsForm items={profile.skills} catalog={catalog} />);
    const user = userEvent.setup();
    expect(screen.getByLabelText('SQL: düzey')).toBeTruthy();
    await user.selectOptions(screen.getByLabelText('Eklenecek beceri'), 'Figma');
    await user.click(screen.getByRole('button', { name: 'Ekle' }));
    await user.click(screen.getByRole('button', { name: 'Becerileri kaydet' }));
    await waitFor(() => expect(calls.bodies).toHaveLength(1));
    expect(calls.bodies).toEqual([
      {
        items: [
          { skill_id: '0190a000-0000-7000-8000-000000000401', level: 3 },
          { skill_id: '0190a000-0000-7000-8000-000000000402' },
        ],
      },
    ]);
  });
});
