// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getListDepartmentsMockHandler } from '@/lib/api/generated/endpoints/directory/directory.msw';
import { getSearchDiscoveryMockHandler } from '@/lib/api/generated/endpoints/discovery/discovery.msw';
import type { AnonProfileDTO } from '@/lib/api/generated/model';
import { navigationMock } from '@/test/navigation-mock';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { DiscoverySearch } from './discovery-search';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0190a000-0000-7000-8000-00000000c001';
const UNI = '0190a000-0000-7000-8000-0000000000e1';
const SKILL = '0190a000-0000-7000-8000-0000000000e2';

const profile = (anon: string): AnonProfileDTO => ({
  anon_id: anon,
  university: { university_id: UNI, name: 'Orta Doğu Teknik Üniversitesi' },
  department: {
    department_id: '0190a000-0000-7000-8000-0000000000e3',
    name: 'Bilgisayar Mühendisliği',
  },
  degree_level: 'bachelor',
  class_year: 3,
  skills: [{ skill_id: SKILL, name: 'Go', level: 4 }],
  languages: [{ language_code: 'en', level: 'C1' }],
  experiences: [
    { kind: 'internship', title: 'Arka uç stajyeri', start_year: 2025 },
    { kind: 'project', title: 'Kampüs uygulaması', start_year: 2024, end_year: 2024 },
    { kind: 'job', title: 'Yarı zamanlı geliştirici', start_year: 2023, end_year: 2024 },
  ],
  profile_completeness: 5,
});

const props = {
  orgId: ORG,
  universities: [{ value: UNI, label: 'Orta Doğu Teknik Üniversitesi' }],
  skills: [{ value: SKILL, label: 'Go' }],
  admin: true,
};

beforeEach(() => {
  navigationMock.router.push.mockClear();
  navigationMock.router.replace.mockClear();
});

describe('DiscoverySearch', () => {
  it('ölçütler istekte (tekrarlı parametre), sonuçlar yalnız bellekte: adres değişmez', async () => {
    const queries: URLSearchParams[] = [];
    server.use(getListDepartmentsMockHandler({ items: [] }));
    server.use(
      getSearchDiscoveryMockHandler(({ request }) => {
        queries.push(new URL(request.url).searchParams);
        return { items: [profile('abcdefgh234567ab')], below_threshold: false };
      }),
    );
    const before = window.location.href;
    renderWithProviders(<DiscoverySearch {...props} />);
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText('Üniversite'), UNI);
    await user.selectOptions(screen.getByLabelText('Sınıf'), '3');
    await user.selectOptions(screen.getByLabelText('Beceri'), SKILL);
    await user.click(screen.getByRole('button', { name: 'Ara' }));
    expect(await screen.findByRole('heading', { name: 'Aday abcdefgh234567ab' })).toBeTruthy();
    expect(queries).toHaveLength(1);
    expect(queries[0]!.getAll('university_id')).toEqual([UNI]);
    expect(queries[0]!.getAll('class_year')).toEqual(['3']);
    expect(queries[0]!.getAll('skill_id')).toEqual([SKILL]);
    expect(queries[0]!.has('degree_level')).toBe(false);
    // Takma adlı profil: ad/e-posta/CV yok; deneyimde kurum adı yok.
    expect(screen.getByText(/· Bilgisayar Mühendisliği$/)).toBeTruthy();
    expect(screen.getByText(/Arka uç stajyeri/)).toBeTruthy();
    // Aynı yıl içinde biten deneyim tek yılla yazılır (WEB-143), ötekiler aralıkla.
    const experiences = screen.getByText(/Arka uç stajyeri/).textContent;
    expect(experiences).toContain('Proje · Kampüs uygulaması · 2024 ·');
    expect(experiences).not.toContain('2024 – 2024');
    expect(experiences).toContain('İş · Yarı zamanlı geliştirici · 2023 – 2024');
    expect(experiences).toContain('Staj · Arka uç stajyeri · 2025 – devam ediyor');
    expect(window.location.href).toBe(before);
    expect(navigationMock.router.push).not.toHaveBeenCalled();
    expect(navigationMock.router.replace).not.toHaveBeenCalled();
  });

  it('10’dan az eşleşmede Go boş liste verir: ölçütleri genişlet', async () => {
    server.use(getSearchDiscoveryMockHandler({ items: [], below_threshold: true }));
    renderWithProviders(<DiscoverySearch {...props} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Ara' }));
    expect(await screen.findByText(/10’dan az/)).toBeTruthy();
  });

  it('keşif hakkı yoksa Go’nun 403’ü çevrilir', async () => {
    server.use(
      problem('get', `/api/v1/orgs/${ORG}/discovery/profiles`, {
        code: 'entitlements.not_entitled',
        status: 403,
      }),
    );
    renderWithProviders(<DiscoverySearch {...props} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Ara' }));
    expect(await screen.findByText(/kullanmak için hakkın yok/)).toBeTruthy();
  });
});
