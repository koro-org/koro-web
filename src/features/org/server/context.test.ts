import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api/http';
import { digestOf } from '@/test/next-cache';

const fetchMineVersioned = vi.fn();
const getCurrentUser = vi.fn();
const redirect = vi.fn((_: unknown): never => {
  throw Object.assign(new Error('NEXT_REDIRECT'), { digest: 'NEXT_REDIRECT;replace' });
});

vi.mock('@/features/me/server/fetch', () => ({
  fetchMineVersioned: (...args: unknown[]) => fetchMineVersioned(...args),
}));
vi.mock('@/features/auth/server/current-user', () => ({ getCurrentUser: () => getCurrentUser() }));
vi.mock('@/i18n/navigation', () => ({ redirect: (arg: unknown) => redirect(arg) }));
vi.mock('next-intl/server', () => ({
  getLocale: async () => 'tr',
  setRequestLocale: () => undefined,
}));

const { loadOrgContext } = await import('./context');
const { OrgForbidden, StudentDataSuspended } = await import('../components/org-forbidden');
const { guardCompanyStudentPage, guardOrgPage } = await import('./guard');

const ORG = '0190a000-0000-7000-8000-00000000c001';
const org = (kind: string) => ({
  data: { org_id: ORG, kind, name: 'Robotik', slug: 'robotik', status: 'active', verified: true },
  etag: '"o1"',
});

beforeEach(() => {
  fetchMineVersioned.mockReset();
  redirect.mockClear();
  getCurrentUser.mockResolvedValue({
    mfa_enabled: true,
    platform_roles: [],
    memberships: [{ org_id: ORG, org_kind: 'club', role: 'member' }],
  });
});

describe('loadOrgContext', () => {
  it('org + ETag + rol ipucu; yönetim rolü yoksa yönetim menüsü kapalı', async () => {
    fetchMineVersioned.mockResolvedValue(org('club'));
    const ctx = await loadOrgContext(ORG, 'club');
    expect(fetchMineVersioned).toHaveBeenCalledWith(`/api/v1/orgs/${ORG}`, { missing: [404] });
    expect(ctx).toMatchObject({
      orgId: ORG,
      kind: 'club',
      etag: '"o1"',
      role: 'member',
      management: false,
      mfaEnabled: true,
      platformAdmin: false,
    });
    expect(ctx.paths.members).toBe(`/kulup/${ORG}/uyeler`);
  });

  it('biçim dışı kimlik ve görünmeyen org 404; API’ye biçim dışı kimlik gitmez', async () => {
    expect(await digestOf(loadOrgContext('robotik', 'club'))).toMatch(/404/);
    expect(fetchMineVersioned).not.toHaveBeenCalled();
    fetchMineVersioned.mockResolvedValue(null);
    expect(await digestOf(loadOrgContext(ORG, 'club'))).toMatch(/404/);
  });

  it('başka türdeki org kendi paneline yönlenir; paneli olmayan tür 404', async () => {
    fetchMineVersioned.mockResolvedValue(org('company'));
    expect(await digestOf(loadOrgContext(ORG, 'club'))).toMatch(/NEXT_REDIRECT/);
    expect(redirect).toHaveBeenCalledWith({ href: `/sirket/${ORG}`, locale: 'tr' });
    fetchMineVersioned.mockResolvedValue(org('platform'));
    expect(await digestOf(loadOrgContext(ORG, 'club'))).toMatch(/404/);
  });
});

describe('guardOrgPage', () => {
  it('403 → anlamlı ekran (kodu taşır); 404 → notFound; diğerleri hata sınırına', async () => {
    const forbidden = (await guardOrgPage(async () => {
      throw new ApiError(403, { code: 'authz.mfa_required' });
    })) as { props: { code?: string } };
    expect(forbidden.props.code).toBe('authz.mfa_required');
    expect(
      await digestOf(
        guardOrgPage(async () => {
          throw new ApiError(404, { code: 'not_found' });
        }),
      ),
    ).toMatch(/404/);
    await expect(
      guardOrgPage(async () => {
        throw new ApiError(503, { code: 'unavailable' });
      }),
    ).rejects.toMatchObject({ status: 503 });
  });
});

describe('şirketin öğrenci sayfaları', () => {
  it('askıda öğrenci okuması hiç başlamaz, sonradan gelen askı reddi de aynı ekranı açar', async () => {
    const read = vi.fn(async () => {
      throw new ApiError(403, { code: 'orgs.org_suspended' });
    });
    const suspended = await guardCompanyStudentPage({ org_id: ORG, status: 'suspended' }, read);
    expect(read).not.toHaveBeenCalled();
    expect(suspended).toMatchObject({ type: StudentDataSuspended });
    const changed = await guardCompanyStudentPage({ org_id: ORG, status: 'active' }, read);
    expect(read).toHaveBeenCalledTimes(1);
    expect(changed).toMatchObject({ type: StudentDataSuspended });
    expect(await guardOrgPage(read)).toMatchObject({ type: OrgForbidden });
  });

  it('askı dışındaki 403 kodunu korur', async () => {
    const result = await guardCompanyStudentPage({ org_id: ORG, status: 'active' }, async () => {
      throw new ApiError(403, { code: 'authz.mfa_required' });
    });
    expect(result).toMatchObject({ type: OrgForbidden, props: { code: 'authz.mfa_required' } });
  });
});
