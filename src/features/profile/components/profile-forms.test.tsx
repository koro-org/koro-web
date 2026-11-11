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
  it('yalnız değişen alan gönderilir; kaydedildi bildirimi', async () => {
    const calls = recorder();
    const me = { first_name: 'Deniz', last_name: 'Örnek', locale: 'tr-TR' } as MeDTO;
    server.use(getUpdateMeMockHandler(async (info) => (await calls.record(info), me)));
    renderWithProviders(
      <AccountForm me={{ first_name: 'Deniz', last_name: 'Örnek', locale: 'tr-TR' }} />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('radio', { name: 'İngilizce' }));
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Kaydedildi.'));
    expect(calls.bodies).toEqual([{ locale: 'en-US' }]);
    expect(navigationMock.router.refresh).toHaveBeenCalled();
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
    await user.click(screen.getByRole('button', { name: 'Profili kaydet' }));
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
    await user.click(screen.getByRole('button', { name: 'Profili kaydet' }));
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
