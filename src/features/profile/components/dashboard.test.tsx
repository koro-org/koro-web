// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { getGetMeResponseMock } from '@/lib/api/generated/endpoints/identity/identity.msw';
import type { MeDTO } from '@/lib/api/generated/model';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  getLocale: async () => 'tr',
  getFormatter: async () => createFormatter({ locale: 'tr', timeZone: 'Europe/Istanbul' }),
  getTranslations: async (arg?: string | { namespace?: string }) =>
    createTranslator({
      locale: 'tr',
      messages: tr,
      namespace: (typeof arg === 'string' ? arg : arg?.namespace) as never,
    }),
}));

const { Dashboard } = await import('./dashboard');

const L = tr.profile.dashboard.links;

/** Öğrenci olmayan, reşit hesap: özet ve öneri okuması yok (işlenmeyen istek testi kırardı). */
const me = (over: Partial<MeDTO>): MeDTO =>
  getGetMeResponseMock({
    first_name: 'Deniz',
    last_name: 'Yılmaz',
    email: 'deniz@ornek.test',
    is_minor: false,
    mfa_enabled: true,
    platform_roles: [],
    memberships: [],
    signup_persona: 'company',
    student: { status: 'none' } as MeDTO['student'],
    ...over,
  });

async function quickLinks(account: MeDTO) {
  renderWithProviders(
    (await resolveServerTree(<Dashboard me={account} edu={null} />)) as ReactElement,
  );
  const nav = screen.getByRole('navigation', { name: tr.profile.dashboard.linksTitle });
  const grid = within(within(nav).getByRole('list'));
  return { nav: within(nav), tiles: grid.getAllByRole('link') };
}

describe('Panel: kurum geçişi (WEB-178, UX sirket-kurum-paneli)', () => {
  it.each([
    ['company', 'company_owner', 'Şirket paneline git', '/sirket'],
    ['university', 'university_rep', 'Üniversite paneline git', '/universite'],
    ['club', 'club_admin', 'Kulübünü yönet', '/kulup'],
  ] as const)(
    '%s görevlisi kuruma hesap menüsünü açmadan tek seçimle geçer; ilk hızlı bağlantı odur',
    async (kind, role, label, href) => {
      const { tiles } = await quickLinks(
        me({ memberships: [{ org_id: 'o1', org_kind: kind, role }] }),
      );
      expect(tiles[0]!.textContent).toBe(label);
      expect(tiles[0]!.getAttribute('href')).toBe(href);
    },
  );

  it('birden çok kulüpte çoğul ad; türler sabit sırayla, tür başına bir bağlantı', async () => {
    const { tiles } = await quickLinks(
      me({
        memberships: [
          { org_id: 'u1', org_kind: 'university', role: 'career_staff' },
          { org_id: 'c1', org_kind: 'club', role: 'club_admin' },
          { org_id: 'c2', org_kind: 'club', role: 'club_admin' },
          { org_id: 's1', org_kind: 'company', role: 'recruiter' },
        ],
      }),
    );
    expect(tiles.slice(0, 3).map((a) => a.textContent)).toEqual([
      'Kulüplerini yönet',
      'Şirket paneline git',
      'Üniversite paneline git',
    ]);
  });

  it('yönetim rolü olmayan üyelik kurum bağlantısı açmaz (ipucu; karar Go’da)', async () => {
    const { tiles } = await quickLinks(
      me({ memberships: [{ org_id: 'c1', org_kind: 'club', role: 'member' }] }),
    );
    const hrefs = tiles.map((a) => a.getAttribute('href'));
    expect(hrefs).not.toContain('/kulup');
    expect(tiles[0]!.textContent).toBe(L.profile);
  });

  it('yeni şirket kaydı ızgaranın dışında ikincil bağlantı; kurum bağlantısının önüne geçmez', async () => {
    const { nav, tiles } = await quickLinks(
      me({ memberships: [{ org_id: 's1', org_kind: 'company', role: 'company_owner' }] }),
    );
    expect(tiles.map((a) => a.textContent)).not.toContain(L.createCompany);
    const create = nav.getByRole('link', { name: L.createCompany });
    expect(create.getAttribute('href')).toBe('/sirket/yeni');
    expect(create.closest('ul')).toBeNull();
  });

  it('platform rolünde şirket kaydı yok, yönetim paneli ızgarada', async () => {
    const { nav, tiles } = await quickLinks(me({ platform_roles: ['support'] }));
    expect(nav.queryByRole('link', { name: L.createCompany })).toBeNull();
    expect(tiles.map((a) => a.textContent)).toContain(L.admin);
  });
});
