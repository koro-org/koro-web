// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getSearchDiscoveryMockHandler } from '@/lib/api/generated/endpoints/discovery/discovery.msw';
import {
  getCreateContactRequestMockHandler,
  getCreateContactRequestResponseMock,
} from '@/lib/api/generated/endpoints/messaging/messaging.msw';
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
  experiences: [{ kind: 'internship', title: 'Arka uç stajyeri', start_year: 2025 }],
  profile_completeness: 5,
});

const props = {
  orgId: ORG,
  universities: [{ value: UNI, label: 'Orta Doğu Teknik Üniversitesi' }],
  skills: [{ value: SKILL, label: 'Go' }],
  canContact: true,
};

beforeEach(() => {
  navigationMock.router.push.mockClear();
  navigationMock.router.replace.mockClear();
});

describe('DiscoverySearch', () => {
  it('ölçütler istekte (tekrarlı parametre), sonuçlar yalnız bellekte: adres değişmez', async () => {
    const queries: URLSearchParams[] = [];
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
    const years = screen.getByRole('group', { name: 'Sınıf' });
    await user.click(within(years).getByLabelText('3'));
    await user.click(within(years).getByLabelText('4'));
    await user.selectOptions(screen.getByLabelText('Beceri'), SKILL);
    await user.click(screen.getByRole('button', { name: 'Ara' }));
    expect(await screen.findByRole('heading', { name: 'Aday abcdefgh234567ab' })).toBeTruthy();
    expect(queries).toHaveLength(1);
    expect(queries[0]!.getAll('university_id')).toEqual([UNI]);
    expect(queries[0]!.getAll('class_year')).toEqual(['3', '4']);
    expect(queries[0]!.getAll('skill_id')).toEqual([SKILL]);
    expect(queries[0]!.has('degree_level')).toBe(false);
    // Takma adlı profil: ad/e-posta/CV yok; deneyimde kurum adı yok.
    expect(screen.getByText('Bilgisayar Mühendisliği')).toBeTruthy();
    expect(screen.getByText(/Arka uç stajyeri/)).toBeTruthy();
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
    expect(await screen.findByText(/kullanılabilir hakkın yok/)).toBeTruthy();
  });

  it('iletişim talebi takma adla gider (kimlik yok), Idempotency-Key ile; birim uyarısı önce', async () => {
    server.use(
      getSearchDiscoveryMockHandler({
        items: [profile('abcdefgh234567ab')],
        below_threshold: false,
      }),
    );
    const sent: { body: unknown; key: string | null }[] = [];
    server.use(
      getCreateContactRequestMockHandler(async ({ request }) => {
        sent.push({
          body: await request.clone().json(),
          key: request.headers.get('idempotency-key'),
        });
        return getCreateContactRequestResponseMock({
          request_id: '0190a000-0000-7000-8000-0000000000e9',
          anon_id: 'abcdefgh234567ab',
          status: 'pending',
        });
      }),
    );
    renderWithProviders(<DiscoverySearch {...props} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Ara' }));
    await user.click(await screen.findByRole('button', { name: 'İletişim talebi gönder' }));
    expect(screen.getByText(/hak geri verilmez/)).toBeTruthy();
    await user.type(screen.getByLabelText('Konu'), 'Yaz stajı');
    await user.type(
      screen.getByLabelText('Mesaj'),
      'Merhaba, yaz stajı programımız için görüşmek isteriz.',
    );
    await user.click(screen.getByRole('button', { name: 'Talebi gönder' }));
    expect(await screen.findByRole('heading', { name: 'Talep gönderildi' })).toBeTruthy();
    expect(sent).toEqual([
      {
        body: {
          anon_id: 'abcdefgh234567ab',
          subject: 'Yaz stajı',
          message: 'Merhaba, yaz stajı programımız için görüşmek isteriz.',
        },
        key: expect.stringMatching(/^[\w-]{8,}$/),
      },
    ]);
    expect(screen.getByRole('link', { name: 'Talebi gör' }).getAttribute('href')).toBe(
      `/sirket/${ORG}/kesif/iletisim-talepleri/0190a000-0000-7000-8000-0000000000e9`,
    );
  });
});
