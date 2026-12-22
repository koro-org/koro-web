// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as cartState from '@/features/purchases/cart/state';
import {
  getCreateSessionMockHandler,
  getDeleteCurrentSessionMockHandler,
  getGetMeMockHandler,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import {
  getAcceptOrgInvitationMockHandler,
  getGetOrgMockHandler,
  getPreviewOrgInvitationMockHandler,
} from '@/lib/api/generated/endpoints/orgs/orgs.msw';
import type { InvitationPreviewDTO, MeDTO, OrgPublicDTO } from '@/lib/api/generated/model';
import { MEMBERSHIPS_PATH } from '@/lib/routes';
import { problem, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { InvitationAccept } from './components/invitation-accept';
import { panelHome } from './target';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('@/lib/hard-navigate', () => ({ hardNavigate: vi.fn() }));

const TOKEN = 'aW52aXRlLXRva2VuLWZvci10ZXN0cw';
const ORG = '0190a000-0000-7000-8000-0000000000c1';
const ACCEPT = '/api/v1/invitations/accept';
const PREVIEW = '/api/v1/invitations/preview';

const INVITATION: InvitationPreviewDTO = {
  org: { org_id: ORG, kind: 'club', name: 'Güzel Sanatlar Kulübü' },
  role: 'club_admin',
  expires_at: '2026-12-25T09:00:00Z',
};

/** Özet isteklerini sayan işleyici; her testte geçerli davet (başka cevap isteyen test üstüne yazar). */
let previews: { url: string; body: unknown }[] = [];
function previewBackend(invitation: InvitationPreviewDTO = INVITATION) {
  server.use(
    getPreviewOrgInvitationMockHandler(async ({ request }) => {
      previews.push({ url: request.url, body: await request.clone().json() });
      return invitation;
    }),
  );
}

const meWith = (memberships: MeDTO['memberships']) => ({ memberships }) as MeDTO;

function openLink(token?: string) {
  window.history.replaceState(null, '', token ? `/davet#token=${token}` : '/davet');
}

/** Kabul isteklerini (adres + gövde) kaydeden işleyici. */
function acceptBackend() {
  const requests: { url: string; body: unknown }[] = [];
  server.use(
    getAcceptOrgInvitationMockHandler(async ({ request }) => {
      requests.push({ url: request.url, body: await request.clone().json() });
      return { membership_id: '0190a000-0000-7000-8000-0000000000d1', org_id: ORG, role: 'member' };
    }),
  );
  return requests;
}

async function signIn(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('E-posta'), 'deniz@ornek.test');
  await user.type(screen.getByLabelText('Parola'), 'dogru-parola');
  await user.click(screen.getByRole('button', { name: 'Giriş yap' }));
}

beforeEach(() => {
  navigationMock.router.replace.mockReset();
  openLink(TOKEN);
  previews = [];
  previewBackend();
});
afterEach(() => window.history.replaceState(null, '', '/'));

describe('InvitationAccept (/davet)', () => {
  it('bağlantıyı açmak daveti kabul etmez, yalnız özetini okur; belirteç yalnız POST gövdesinde gider, başarıda adresten silinir ve panele geçilir', async () => {
    const requests = acceptBackend();
    server.use(getGetMeMockHandler(meWith([{ org_id: ORG, org_kind: 'club', role: 'member' }])));
    renderWithProviders(<InvitationAccept signedIn />);

    const button = await screen.findByRole('button', { name: 'Daveti kabul et' });
    expect(requests).toEqual([]);
    await userEvent.setup().click(button);

    await waitFor(() =>
      expect(navigationMock.router.replace).toHaveBeenCalledWith(`/kulup/${ORG}`),
    );
    expect(requests).toHaveLength(1);
    expect(requests[0]!.body).toEqual({ token: TOKEN });
    const url = new URL(requests[0]!.url);
    expect(url.pathname).toBe(ACCEPT);
    expect(url.search).toBe('');
    expect(window.location.hash).toBe('');
    expect(screen.getByRole('heading', { name: 'Davet kabul edildi.' })).toBeTruthy();
  });

  it('oturum yoksa giriş bu sayfada; girişten sonra adres (belirteç) yerinde, kabul düğmeyle', async () => {
    const requests = acceptBackend();
    server.use(
      getCreateSessionMockHandler({
        user_id: '0190a000-0000-7000-8000-0000000000aa',
        mfa_required: false,
      }),
      getGetMeMockHandler(meWith([{ org_id: ORG, org_kind: 'company', role: 'recruiter' }])),
    );
    renderWithProviders(<InvitationAccept signedIn={false} />);
    const user = userEvent.setup();

    expect(await screen.findByRole('button', { name: 'Giriş yap' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Hesap oluştur' }).getAttribute('href')).toBe('/kayit');
    await signIn(user);

    await user.click(await screen.findByRole('button', { name: 'Daveti kabul et' }));
    expect(navigationMock.router.replace).toHaveBeenCalledTimes(1);
    expect(navigationMock.router.replace).toHaveBeenLastCalledWith(`/sirket/${ORG}`);
    expect(requests.map((r) => r.body)).toEqual([{ token: TOKEN }]);
  });

  it('Go 401 (cookie geçersiz) → yerinde giriş formu; belirteç adreste kalır', async () => {
    server.use(problem('post', ACCEPT, { code: 'unauthenticated', status: 401 }));
    renderWithProviders(<InvitationAccept signedIn />);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Daveti kabul et' }));
    expect(await screen.findByRole('button', { name: 'Giriş yap' })).toBeTruthy();
    expect(window.location.hash).toBe(`#token=${TOKEN}`);
  });

  it('Go 404 (başka adrese gönderilmiş / kullanılmış) → açıklama, yerinde çıkış sonra giriş formu', async () => {
    let logouts = 0;
    server.use(
      problem('post', ACCEPT, { code: 'not_found', status: 404 }),
      getDeleteCurrentSessionMockHandler(() => void (logouts += 1)),
    );
    renderWithProviders(<InvitationAccept signedIn />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Daveti kabul et' }));

    expect(
      await screen.findByRole('heading', { name: 'Bu davet geçersiz ya da süresi dolmuş.' }),
    ).toBeTruthy();
    expect(window.location.hash).toBe(`#token=${TOKEN}`);
    await user.click(screen.getByRole('button', { name: 'Çıkış yap' }));
    expect(await screen.findByRole('button', { name: 'Giriş yap' })).toBeTruthy();
    expect(logouts).toBe(1);
  });

  it.each([
    ['orgs.invitation_expired', 409, 'Davetin süresi dolmuş. Yeni bir davet iste.'],
    ['orgs.already_member', 409, 'Zaten üyesin'],
    ['orgs.club_admin_requires_adult_student', 422, '18 yaşını doldurmuş'],
  ])('Go %s → formun hata iletisi', async (code, status, text) => {
    server.use(problem('post', ACCEPT, { code, status }));
    renderWithProviders(<InvitationAccept signedIn />);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Daveti kabul et' }));
    expect((await screen.findByRole('alert')).textContent).toContain(text);
    expect(navigationMock.router.replace).not.toHaveBeenCalled();
  });

  it('Go kabulden sonra oturumları kapattıysa (yönetim rolü) → yeniden giriş, tür public org okumasından', async () => {
    acceptBackend();
    server.use(
      problem('get', '/api/v1/me', { code: 'unauthenticated', status: 401 }),
      getGetOrgMockHandler({ org_id: ORG, kind: 'university' } as OrgPublicDTO),
    );
    renderWithProviders(<InvitationAccept signedIn />);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Daveti kabul et' }));

    expect(await screen.findByRole('link', { name: 'Yeniden giriş yap' })).toBeTruthy();
    expect(screen.getByText(/oturumların kapatıldı/)).toBeTruthy();
    expect(navigationMock.router.replace).not.toHaveBeenCalled();
    expect(window.location.hash).toBe('');
  });

  it('oturumlar kapandıysa önbellek ve sepetler silinir; oturum sürüyorsa dokunulmaz (WEB-036)', async () => {
    acceptBackend();
    const clearAll = vi.spyOn(cartState, 'clearAllCarts');
    server.use(getGetMeMockHandler(meWith([{ org_id: ORG, org_kind: 'club', role: 'member' }])));
    const first = renderWithProviders(<InvitationAccept signedIn />);
    first.client.setQueryData(['/api/v1/me'], { user_id: 'u1' });
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Daveti kabul et' }));
    await waitFor(() => expect(navigationMock.router.replace).toHaveBeenCalled());
    expect(clearAll).not.toHaveBeenCalled();
    expect(first.client.getQueryData(['/api/v1/me'])).toEqual({ user_id: 'u1' });
    first.unmount();

    openLink(TOKEN);
    server.use(
      problem('get', '/api/v1/me', { code: 'unauthenticated', status: 401 }),
      getGetOrgMockHandler({ org_id: ORG, kind: 'company' } as OrgPublicDTO),
    );
    const second = renderWithProviders(<InvitationAccept signedIn />);
    second.client.setQueryData(['/api/v1/me'], { user_id: 'u1' });
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Daveti kabul et' }));
    expect(await screen.findByRole('link', { name: 'Yeniden giriş yap' })).toBeTruthy();
    expect(clearAll).toHaveBeenCalledTimes(1);
    expect(second.client.getQueryData(['/api/v1/me'])).toBeUndefined();
    clearAll.mockRestore();
  });

  it('belirteç yoksa istek atmaz, e-postadaki bağlantıyı yeniden açmayı söyler', async () => {
    const requests = acceptBackend();
    openLink();
    renderWithProviders(<InvitationAccept signedIn />);
    expect(await screen.findByRole('heading', { name: 'Davet bağlantısı eksik' })).toBeTruthy();
    expect(screen.getByText(/Davet e-postasındaki bağlantının tamamını aç/)).toBeTruthy();
    expect(screen.queryByText(/süresi dolmuş/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Daveti kabul et' })).toBeNull();
    expect(requests).toEqual([]);
  });
});

describe('davet özeti (BE-241)', () => {
  it('kurum, rol ve sonucu kabulden önce; belirteç yalnız gövdede; yeniden çizimde tekrar sorulmaz', async () => {
    const accepts = acceptBackend();
    const view = renderWithProviders(<InvitationAccept signedIn />);
    expect(await screen.findByText('Güzel Sanatlar Kulübü')).toBeTruthy();
    expect(screen.getByText('Yönetici daveti · Kulüp yöneticisi')).toBeTruthy();
    expect(screen.getByText('Kabul edince kulübün yönetim paneline girersin.')).toBeTruthy();
    view.client.setQueryData(['x'], 1);
    window.dispatchEvent(new Event('focus'));
    window.dispatchEvent(new Event('hashchange'));
    expect(previews).toHaveLength(1);
    expect(previews[0]!.body).toEqual({ token: TOKEN });
    expect(new URL(previews[0]!.url).search).toBe('');
    expect(
      JSON.stringify(
        view.client
          .getQueryCache()
          .getAll()
          .map((q) => q.queryKey),
      ),
    ).not.toContain(TOKEN);
    expect(accepts).toEqual([]);
  });

  it('üyelik daveti: yönetim panelinden söz etmez', async () => {
    previewBackend({ ...INVITATION, role: 'member' });
    renderWithProviders(<InvitationAccept signedIn />);
    expect(await screen.findByText('Üyelik daveti')).toBeTruthy();
    expect(screen.getByText('Kabul edince kulübün üyesi olursun.')).toBeTruthy();
  });

  it('oturumsuzken özet istenmez; 404 → geçersiz davet, 401 → giriş', async () => {
    const anonymous = renderWithProviders(<InvitationAccept signedIn={false} />);
    expect(await screen.findByRole('button', { name: 'Giriş yap' })).toBeTruthy();
    expect(previews).toEqual([]);
    anonymous.unmount();
    server.use(problem('post', PREVIEW, { code: 'not_found', status: 404 }));
    const gone = renderWithProviders(<InvitationAccept signedIn />);
    expect(
      await screen.findByRole('heading', { name: 'Bu davet geçersiz ya da süresi dolmuş.' }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Daveti kabul et' })).toBeNull();
    gone.unmount();
    server.use(problem('post', PREVIEW, { code: 'unauthenticated', status: 401 }));
    renderWithProviders(<InvitationAccept signedIn />);
    expect(await screen.findByRole('button', { name: 'Giriş yap' })).toBeTruthy();
  });

  it('başka hata: "Tekrar dene" özeti yeniden okur', async () => {
    server.use(problem('post', PREVIEW, { code: 'internal', status: 500 }));
    renderWithProviders(<InvitationAccept signedIn />);
    expect(await screen.findByRole('alert')).toBeTruthy();
    previewBackend();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Tekrar dene' }));
    expect(await screen.findByText('Güzel Sanatlar Kulübü')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: 'Daveti kabul et' })).toBeTruthy();
  });

  it('özet hız sınırına takılsa da davet kabul edilir (WEB-136)', async () => {
    const accepts = acceptBackend();
    server.use(
      problem('post', PREVIEW, { code: 'rate_limited', status: 429 }),
      getGetMeMockHandler(meWith([{ org_id: ORG, org_kind: 'club', role: 'member' }])),
    );
    renderWithProviders(<InvitationAccept signedIn />);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText(/daveti yine de kabul edebilirsin/)).toBeTruthy();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Daveti kabul et' }));
    await waitFor(() =>
      expect(navigationMock.router.replace).toHaveBeenCalledWith(`/kulup/${ORG}`),
    );
    expect(accepts.map((r) => r.body)).toEqual([{ token: TOKEN }]);
  });
});

describe('panelHome', () => {
  it('paneli olan tür → panel kökü; diğerleri → üyeliklerim', () => {
    expect(panelHome('club', ORG)).toBe(`/kulup/${ORG}`);
    expect(panelHome('company', ORG)).toBe(`/sirket/${ORG}`);
    expect(panelHome('university', ORG)).toBe(`/universite/${ORG}`);
    expect(panelHome('ngo', ORG)).toBe(MEMBERSHIPS_PATH);
    expect(panelHome(undefined, ORG)).toBe(MEMBERSHIPS_PATH);
  });
});

describe('kabul sonrası hedef', () => {
  it('yeni üyelik getMe listesinde yoksa üyeliklerim sayfası', async () => {
    acceptBackend();
    server.use(getGetMeMockHandler(meWith([])));
    renderWithProviders(<InvitationAccept signedIn />);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Daveti kabul et' }));
    await waitFor(() =>
      expect(navigationMock.router.replace).toHaveBeenCalledWith(MEMBERSHIPS_PATH),
    );
  });
});
