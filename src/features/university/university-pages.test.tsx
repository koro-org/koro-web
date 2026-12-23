// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { UniversityStats } from '@/lib/api/generated/model';
import { ApiError } from '@/lib/api/http';
import { orgPanelPaths, SECURITY_PATH, universityPanelPaths } from '@/lib/routes';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

const { context, read, me } = vi.hoisted(() => ({
  context: vi.fn(),
  read: vi.fn(),
  me: { mfa_enabled: false },
}));
vi.mock('@/features/auth/server/current-user', () => ({ getCurrentUser: async () => me }));
vi.mock('@/features/org/server/context', () => ({ openOrgPage: context }));
vi.mock('@/features/me/server/fetch', () => ({ fetchMine: read }));
vi.mock('@/features/university/server/university', () => ({
  loadUniversityRecord: () => ({ university_id: 'u', city: 'Ankara', type: 'state' }),
}));
vi.mock('@/features/stats/server/panel-filters', () => ({
  universityFilterOptions: (filters: unknown) => ({
    filters,
    clubs: [{ value: CLUB, label: 'Robotik Kulübü' }],
  }),
  universityFilterSet: () => undefined,
}));
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  getLocale: async () => 'tr',
  getFormatter: async () => createFormatter({ locale: 'tr', timeZone: 'Europe/Istanbul' }),
  getTranslations: async (namespace?: string) =>
    createTranslator({ locale: 'tr', messages: tr, namespace: namespace as never }),
}));

const { default: Overview } = await import('@/app/[locale]/(org)/universite/[org]/page');
const { default: Team } = await import('@/app/[locale]/(org)/universite/[org]/uyeler/page');
const { default: Invitations } =
  await import('@/app/[locale]/(org)/universite/[org]/davetler/page');
const ORG = '0190a000-0000-7000-8000-00000000a001';
const CLUB = '0190a000-0000-7000-8000-00000000c001';
const paths = orgPanelPaths('university', ORG);
const university = universityPanelPaths(paths.home);
const rep = {
  orgId: ORG,
  userId: 'u1',
  org: { name: 'Örnek Üniversite' },
  paths,
  role: 'university_rep',
  management: true,
  platformAdmin: false,
};
const params = Promise.resolve({ locale: 'tr', org: ORG });
const small = { below_threshold: true, count: null };
const stats: UniversityStats = {
  range: { from: '2026-10-03', to: '2026-11-01' },
  pending: { club_claims: 0, offering_approvals: 1 },
  clubs: {
    total: 8,
    claimed: 8,
    active_in_range: 0,
    events_in_range: 0,
    participants: small,
    items: [],
  },
  students: {
    total: small,
    new_in_range: small,
    by_faculty: [],
    by_department: [],
    by_class_year: [],
    by_degree_level: [],
  },
};
const home = (search = {}) => <Overview params={params} searchParams={Promise.resolve(search)} />;
const pending = () => screen.getByRole('region', { name: tr.stats.university.pending.title });

async function draw(node: ReactNode) {
  return renderWithProviders((await resolveServerTree(node)) as ReactElement);
}

beforeEach(() => {
  context.mockResolvedValue(rep);
  read.mockReset().mockResolvedValue(stats);
});

describe('üniversite ana sayfası', () => {
  it('bekleyen işleri rapordan önce bir kez gösterir, her sayı kendi listesine gider', async () => {
    await draw(home());
    const links = within(pending()).getAllByRole('link');
    expect(screen.getAllByRole('link')[0]).toBe(links[0]);
    expect(links).toHaveLength(2);
    expect(links[0]?.getAttribute('href')).toBe(university.offeringApprovals);
    expect(links[1]?.getAttribute('href')).toBe(`${university.clubClaims}?durum=pending`);
    expect(within(pending()).getByRole('link', { name: 'Kulüp paketleri 1' })).toBe(links[0]);
    expect(within(pending()).getByRole('link', { name: 'Kulüp sahiplenme başvuruları 0' })).toBe(
      links[1],
    );
    expect(screen.queryByRole('link', { name: /Davetler/ })).toBeNull();
    expect(read).toHaveBeenCalledOnce();
  });

  it('iki sıfırda yalnız boş durumu, okunamayan istatistikte sayısız kısayolları gösterir', async () => {
    read.mockResolvedValueOnce({ ...stats, pending: { club_claims: 0, offering_approvals: 0 } });
    const view = await draw(home());
    expect(within(pending()).getByText(tr.stats.university.pending.empty)).toBeTruthy();
    expect(within(pending()).queryByRole('link')).toBeNull();
    view.unmount();
    read.mockRejectedValueOnce(new ApiError(403, { code: 'forbidden' }));
    await draw(home());
    expect(screen.queryByText(tr.org.forbidden.mfaTitle)).toBeNull();
    expect(within(pending()).getByRole('link', { name: 'Kulüp paketleri' })).toBeTruthy();
    expect(screen.queryByText(tr.stats.university.pending.empty)).toBeNull();
    expect(within(pending()).queryByText('0')).toBeNull();
  });

  it('MFA eksikse istatistiklerin yerinde uyarı ve kurulum; sayfanın kalanı yerinde, tek okuma (WEB-207)', async () => {
    const F = tr.org.forbidden;
    read.mockRejectedValueOnce(new ApiError(403, { code: 'authz.mfa_required' }));
    await draw(home());
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain(rep.org.name);
    expect(screen.getByRole('heading', { level: 2, name: F.mfaTitle })).toBeTruthy();
    expect(screen.getByText(F.mfaSetupBody)).toBeTruthy();
    expect(screen.getByRole('link', { name: F.mfaSetup }).getAttribute('href')).toBe(SECURITY_PATH);
    expect(screen.getByText('Ankara')).toBeTruthy();
    expect(within(pending()).getByRole('link', { name: 'Kulüp paketleri' })).toBeTruthy();
    expect(read).toHaveBeenCalledOnce();
  });

  it('seçilen kulüp ve yanıt dönemi görünür, filtre kalkınca tüm kulüpler yazılır', async () => {
    const view = await draw(home({ kulup: CLUB }));
    expect(screen.getByRole('heading', { name: /^Robotik Kulübü · 3 Eki 2026/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Üniversite geneli' })).toBeTruthy();
    expect(screen.getByText(tr.stats.range.hintMonths)).toBeTruthy();
    view.unmount();
    await draw(home());
    expect(screen.getByRole('heading', { name: /^Tüm kulüpler · 3 Eki 2026/ })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /^Robotik Kulübü/ })).toBeNull();
  });

  it('kariyer merkezinde sayı görünür, karar ve davet bağlantıları yok', async () => {
    context.mockResolvedValueOnce({ ...rep, role: 'career_staff' });
    await draw(home());
    expect(within(pending()).getByText('1')).toBeTruthy();
    expect(within(pending()).queryByRole('link')).toBeNull();
    expect(screen.queryByRole('link', { name: /Davetler|Üniversite ekibi/ })).toBeNull();
  });
});

describe('üniversite ekibi ve davetler', () => {
  it('oturum kimliğini ekip satırına geçirir ve geçerli rol filtresini korur', async () => {
    read.mockResolvedValueOnce({
      items: [
        {
          membership_id: 'm1',
          role: rep.role,
          status: 'active',
          user: { user_id: rep.userId, first_name: 'Ece', last_name: 'Ak' },
        },
      ],
    });
    await draw(<Team params={params} searchParams={Promise.resolve({ rol: rep.role })} />);
    expect(screen.getByRole('heading', { name: 'Üniversite ekibi' })).toBeTruthy();
    expect(screen.getByRole('article', { name: 'Ece Ak Sen' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Görevdekiler' }).getAttribute('href')).toContain(
      'rol=university_rep',
    );
    expect(screen.getByRole('link', { name: 'Üyeliklerimi gör' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Üyelikten çıkar' })).toBeNull();
  });

  it('doğrudan davette temsilciye tek açıklama ve ekibe dönüş sunar', async () => {
    await draw(<Invitations params={params} />);
    expect(screen.getByRole('heading', { name: 'Davetleri Koro ekibi yönetir.' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ekibe dön' }).getAttribute('href')).toBe(
      paths.members,
    );
    expect(read).not.toHaveBeenCalled();
  });

  it('üye olmayan platform yöneticisinin davet listesi ve formu korunur', async () => {
    context.mockResolvedValueOnce({ ...rep, role: undefined, platformAdmin: true });
    read.mockResolvedValueOnce({ items: [] });
    await draw(<Invitations params={params} />);
    expect(read.mock.calls[0]?.[0]).toContain(`/orgs/${ORG}/invitations`);
    expect(screen.getByRole('heading', { name: tr.members.invitations.title })).toBeTruthy();
    expect(screen.queryByText(tr.university.members.invitationsByPlatform)).toBeNull();
  });
});
