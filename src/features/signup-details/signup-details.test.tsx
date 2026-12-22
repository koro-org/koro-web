// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SignedInGates } from '@/features/auth/components/signed-in-shell';
import { getGetNoticeVersionMockHandler } from '@/lib/api/generated/endpoints/consent/consent.msw';
import {
  getGetMeResponseMock,
  getUpdateMeMockHandler,
  getUpdateMeResponseMock,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import type { MeDTO } from '@/lib/api/generated/model';
import { termsNotice } from '@/test/fixtures/notices';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

const nav = vi.hoisted(() => ({ pathname: '/panel' }));
const getCurrentUser = vi.hoisted(() => vi.fn());

vi.mock('@/i18n/navigation', async () => ({
  ...(await import('@/test/navigation-mock')).navigationMock,
  usePathname: () => nav.pathname,
}));
vi.mock('@/features/auth/server/current-user', () => ({ getCurrentUser }));
// Üst çubuk bu testin konusu değil (sunucu parçaları).
vi.mock('@/features/auth/components/session-bar', () => ({ SessionBar: () => null }));
vi.mock('@/components/shell/site-header', () => ({ SiteHeader: () => null }));

const TITLE = 'Bilgilerini kontrol et';
const BIRTH_TITLE = 'Doğum tarihini ekle';
const SUBMIT = { name: 'Onayla ve devam et' };
const PERSONA = { name: 'Koro’ya nasıl katılıyorsun?' };

/** Bütün kapılardan geçen öğrenci; testler yalnız farkı verir. */
async function renderAs(me: Partial<MeDTO>, pathname = '/panel') {
  nav.pathname = pathname;
  getCurrentUser.mockResolvedValue({
    ...getGetMeResponseMock(),
    first_name: 'Deniz',
    last_name: 'Örnek',
    signup_persona: 'student',
    birth_date: undefined,
    birth_date_required: true,
    signup_details_unconfirmed: true,
    terms: { acceptance_required: false },
    ...me,
  });
  // Doğrudan çağrı: `resolveServerTree` yalnız async bileşenleri açar.
  const tree = await resolveServerTree(
    await SignedInGates({
      children: (
        <main id="main">
          <h1>Sayfa içeriği</h1>
        </main>
      ),
    }),
  );
  renderWithProviders(<>{tree}</>);
  // Kapı ekranları çizilince iner (WEB-214).
  await screen.findByRole('heading', { level: 1 });
}

beforeEach(() => navigationMock.router.refresh.mockReset());

describe('Kayıt bilgilerinin onayı (BE-269, WEB-150)', () => {
  it('içerik yerine dolu form: ad, kişi türü ve eksik doğum tarihi tek ekranda; kapatma yok', async () => {
    await renderAs({});
    const title = screen.getByRole('heading', { level: 1, name: TITLE });
    expect(document.activeElement).toBe(title);
    expect(screen.queryByRole('heading', { name: 'Sayfa içeriği' })).toBeNull();
    expect(screen.queryByRole('heading', { name: BIRTH_TITLE })).toBeNull();
    expect(screen.getByRole('main').querySelector('[data-slot="hesap-kart"] h1')).toBe(title);
    expect((screen.getByLabelText('Ad') as HTMLInputElement).value).toBe('Deniz');
    expect((screen.getByLabelText('Soyad') as HTMLInputElement).value).toBe('Örnek');
    const persona = screen.getByRole('radiogroup', PERSONA);
    expect((within(persona).getByLabelText('Öğrenciyim') as HTMLInputElement).checked).toBe(true);
    expect(screen.getByLabelText('Doğum tarihi').hasAttribute('required')).toBe(true);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([SUBMIT.name]);
    expect(screen.getByRole('link', { name: 'Kişisel veri taleplerim' }).getAttribute('href')).toBe(
      '/ayarlar/kvkk',
    );
  });

  it('doğum tarihi yazılmadan gitmez; tek istek hepsini yazar ve onaylar, sonra sayfa yenilenir', async () => {
    const calls = recorder();
    server.use(
      getUpdateMeMockHandler(async (info) => (await calls.record(info), getUpdateMeResponseMock())),
    );
    await renderAs({});
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', SUBMIT));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Doğum tarihi: Bu alanı doldur.',
    );
    expect(calls.bodies).toEqual([]);

    await user.clear(screen.getByLabelText('Ad'));
    await user.type(screen.getByLabelText('Ad'), 'Derya');
    await user.type(screen.getByLabelText('Doğum tarihi'), '2004-05-17');
    await user.click(screen.getByRole('button', SUBMIT));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(calls.bodies).toEqual([
      {
        first_name: 'Derya',
        last_name: 'Örnek',
        signup_persona: 'student',
        birth_date: '2004-05-17',
        confirm_signup_details: true,
      },
    ]);
  });

  it('öğrenci olmayan doğum tarihi görmez; yazıp vazgeçtiği tarih gönderilmez', async () => {
    const calls = recorder();
    server.use(
      getUpdateMeMockHandler(async (info) => (await calls.record(info), getUpdateMeResponseMock())),
    );
    await renderAs({});
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Doğum tarihi'), '2004-05-17');
    await user.click(screen.getByLabelText('Bir şirketi temsil ediyorum'));
    expect(screen.queryByLabelText('Doğum tarihi')).toBeNull();
    await user.click(screen.getByRole('button', SUBMIT));
    await waitFor(() => expect(calls.bodies).toHaveLength(1));
    expect(calls.bodies[0]).toEqual({
      first_name: 'Deniz',
      last_name: 'Örnek',
      signup_persona: 'company',
      confirm_signup_details: true,
    });
  });

  it('hesapta doğum tarihi varsa yeniden sorulmaz', async () => {
    await renderAs({ birth_date: '2004-05-17', birth_date_required: false });
    expect(screen.getByRole('heading', { name: TITLE })).toBeTruthy();
    expect(screen.queryByLabelText('Doğum tarihi')).toBeNull();
  });

  it('başka yerden onaylanmışsa (409 signup_persona_locked) ileti + sayfa yenilenir', async () => {
    server.use(
      problem('patch', '/api/v1/me', { code: 'identity.signup_persona_locked', status: 409 }),
    );
    await renderAs({ birth_date: '2004-05-17', birth_date_required: false });
    const user = userEvent.setup();
    await user.click(screen.getByLabelText('Bir kulübü temsil ediyorum'));
    await user.click(screen.getByRole('button', SUBMIT));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Kayıt türün onaylandı, artık değiştirilemez.',
    );
    expect(navigationMock.router.refresh).toHaveBeenCalled();
  });

  it('kişisel veri başvuruları ve izinler açık kalır, tek notla', async () => {
    for (const path of ['/ayarlar/kvkk', '/ayarlar/gizlilik']) {
      await renderAs({}, path);
      expect(screen.getByRole('heading', { name: 'Sayfa içeriği' })).toBeTruthy();
      const note = screen.getByRole('note');
      expect(note.textContent).toContain('Kayıt bilgilerini henüz onaylamadın.');
      expect(within(note).getByRole('link', { name: TITLE }).getAttribute('href')).toBe('/panel');
      cleanup();
    }
  });

  it('sıra: önce koşul kabulü; onaylı hesapta (ve alanı bilmeyen Go’da) yalnız eski istemler', async () => {
    server.use(getGetNoticeVersionMockHandler(termsNotice));
    await renderAs({
      terms: {
        acceptance_required: true,
        current_notice_version_id: '0190a000-0000-7000-8000-000000000001',
      },
      sms_available: false,
    });
    expect(screen.getByRole('main').querySelector('[data-slot="hesap-kart"] h1')).toBe(
      screen.getByRole('heading', { level: 1, name: 'Kullanım koşullarını kabul et' }),
    );
    expect(screen.queryByRole('heading', { name: TITLE })).toBeNull();
    cleanup();

    for (const signup_details_unconfirmed of [false, undefined]) {
      await renderAs({ signup_details_unconfirmed });
      expect(screen.getByRole('main').querySelector('[data-slot="hesap-kart"] h1')).toBe(
        screen.getByRole('heading', { level: 1, name: BIRTH_TITLE }),
      );
      expect(screen.queryByRole('heading', { name: TITLE })).toBeNull();
      cleanup();
    }
    await renderAs({ signup_details_unconfirmed: false, birth_date_required: false });
    expect(screen.getByRole('heading', { name: 'Sayfa içeriği' })).toBeTruthy();
  });
});
