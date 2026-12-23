// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import {
  getRevokeMyOtherSessionsMockHandler,
  getRevokeMySessionMockHandler,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import type { MySessionDTO } from '@/lib/api/generated/model';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { SecurityEvents } from './security-events';
import { SessionsList } from './sessions-list';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const PATH = '/api/v1/me/sessions/revoke-others';
const PASSWORD = 'uzun-ve-ozel-bir-parola';
const BUTTON = 'Diğer oturumların hepsini kapat';
const DONE = 'Diğer oturumların kapatıldı.';

function session(id: string, current: boolean): MySessionDTO {
  return {
    session_id: id,
    client_kind: 'web',
    current,
    created_at: '2026-12-20T10:00:00Z',
    last_seen_at: '2026-12-22T10:00:00Z',
    expires_at: '2027-01-20T10:00:00Z',
  } as MySessionDTO;
}
const CURRENT = session('s1', true);
const OTHER = session('s2', false);

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: BUTTON }));
  return within(await screen.findByRole('alertdialog'));
}

beforeEach(() => navigationMock.router.refresh.mockReset());

describe('SessionsList: diğer oturumların hepsini kapat (WEB-208)', () => {
  it('yalnız bu oturum varsa düğme yok; devam sayfası varsa var', () => {
    const { unmount } = renderWithProviders(
      <SessionsList first={{ items: [CURRENT] }} reauth="password" />,
    );
    expect(screen.queryByRole('button', { name: BUTTON })).toBeNull();
    unmount();
    renderWithProviders(
      <SessionsList first={{ items: [CURRENT], next_cursor: 'x' }} reauth="password" />,
    );
    expect(screen.getByRole('button', { name: BUTTON })).toBeTruthy();
  });

  it('parola kanıtıyla kapatır: liste yenilenir, sonuç duyurulur, odak başlığa gider', async () => {
    const calls = recorder();
    server.use(getRevokeMyOtherSessionsMockHandler((info) => calls.record(info)));
    renderWithProviders(<SessionsList first={{ items: [CURRENT, OTHER] }} reauth="password" />);
    const user = userEvent.setup();
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('');

    const dialog = await openDialog(user);
    await user.type(dialog.getByLabelText('Mevcut parolan'), PASSWORD);
    await user.click(dialog.getByRole('button', { name: 'Hepsini kapat' }));

    await waitFor(() => expect(status.textContent).toBe(DONE));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(calls.bodies).toEqual([{ reauth: { password: PASSWORD } }]);
    expect(navigationMock.router.refresh).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Açık oturumlar' }));
  });

  it('iki adımlı doğrulama açıksa kod ister', async () => {
    const calls = recorder();
    server.use(getRevokeMyOtherSessionsMockHandler((info) => calls.record(info)));
    renderWithProviders(<SessionsList first={{ items: [CURRENT, OTHER] }} reauth="totp" />);
    const user = userEvent.setup();
    const dialog = await openDialog(user);
    expect(dialog.queryByLabelText('Mevcut parolan')).toBeNull();
    await user.type(dialog.getByLabelText('Doğrulama kodu'), '123456');
    await user.click(dialog.getByRole('button', { name: 'Hepsini kapat' }));
    await waitFor(() => expect(calls.bodies).toEqual([{ reauth: { totp_code: '123456' } }]));
  });

  it.each([
    ['identity.reauth_failed', 403, 'Parola ya da doğrulama kodu hatalı.', 0],
    ['identity.reauth_required', 403, 'kimliğini yeniden doğrulaman gerekiyor', 1],
    ['rate_limited', 429, 'Çok fazla deneme yaptın.', 0],
  ])('%s: pencere açık kalır, ileti görünür', async (code, status, message, refreshes) => {
    server.use(
      problem(
        'post',
        PATH,
        { code, status },
        { headers: status === 429 ? { 'Retry-After': '90' } : {} },
      ),
    );
    renderWithProviders(<SessionsList first={{ items: [CURRENT, OTHER] }} reauth="password" />);
    const user = userEvent.setup();
    const dialog = await openDialog(user);
    await user.type(dialog.getByLabelText('Mevcut parolan'), PASSWORD);
    await user.click(dialog.getByRole('button', { name: 'Hepsini kapat' }));
    expect((await dialog.findByRole('alert')).textContent).toContain(message);
    expect(screen.queryByText(DONE)).toBeNull();
    expect(navigationMock.router.refresh).toHaveBeenCalledTimes(refreshes);
    if (status === 429) {
      const submit = dialog.getByRole('button', { name: 'Hepsini kapat' });
      expect(submit.getAttribute('aria-disabled')).toBe('true');
    }
  });

  it('vazgeçince istek gitmez, odak düğmeye döner', async () => {
    renderWithProviders(<SessionsList first={{ items: [CURRENT, OTHER] }} reauth="password" />);
    const user = userEvent.setup();
    const dialog = await openDialog(user);
    await user.click(dialog.getByRole('button', { name: 'Vazgeç' }));
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: BUTTON })),
    );
    expect(navigationMock.router.refresh).not.toHaveBeenCalled();
  });
});

describe('SessionsList: tek oturumu kapat (WEB-232)', () => {
  const REVOKE = 'Oturumu kapat';
  const PHONE = {
    ...session('s3', false),
    client_kind: 'mobile',
    device_label: 'Pixel 9',
  } as const;
  const PHONE_PATH = '/api/v1/me/sessions/s3/revoke';

  function show(reauth: 'password' | 'totp' = 'password') {
    renderWithProviders(
      <SessionsList first={{ items: [CURRENT, OTHER, PHONE] }} reauth={reauth} />,
    );
    return userEvent.setup();
  }
  const trigger = () =>
    within(screen.getByRole('article', { name: 'Pixel 9' })).getByRole('button', { name: REVOKE });
  async function open(user: ReturnType<typeof userEvent.setup>) {
    await user.click(trigger());
    return within(await screen.findByRole('alertdialog', { name: 'Oturum kapatılsın mı?' }));
  }
  type Dialog = Awaited<ReturnType<typeof open>>;
  async function submit(user: ReturnType<typeof userEvent.setup>, dialog: Dialog) {
    await user.type(dialog.getByLabelText('Mevcut parolan'), PASSWORD);
    await user.click(dialog.getByRole('button', { name: REVOKE }));
  }
  const title = () => screen.getByRole('heading', { name: 'Açık oturumlar' });

  it('bu oturumda düğme yok; pencere kapanacak cihazı ve zamanlarını açıklamasında yazar', async () => {
    const user = show();
    expect(screen.getAllByRole('button', { name: REVOKE })).toHaveLength(2);
    await open(user);
    const description = document.getElementById(
      screen.getByRole('alertdialog').getAttribute('aria-describedby')!,
    )!;
    expect(description.textContent).toMatch(
      /^Pixel 9Açılış: 20 Ara 2026.+Son etkinlik: 22 Ara 2026/,
    );
    expect(description.textContent).toContain('Şu an kullandığın oturum açık kalır.');
  });

  it('kanıtla yalnız o oturumu kapatır: liste yenilenir, sonuç duyurulur, odak başlığa gider', async () => {
    const calls = recorder();
    const paths: string[] = [];
    server.use(
      getRevokeMySessionMockHandler((info) => {
        paths.push(new URL(info.request.url).pathname);
        return calls.record(info);
      }),
    );
    const user = show();
    await submit(user, await open(user));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Oturum kapatıldı.'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(paths).toEqual([PHONE_PATH]);
    expect(calls.bodies).toEqual([{ reauth: { password: PASSWORD } }]);
    expect(navigationMock.router.refresh).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(title());
    // Yeni pencere eski sonucu siler.
    await open(user);
    expect(screen.queryByText('Oturum kapatıldı.')).toBeNull();
  });

  it('iki adımlı doğrulama açıksa kod ister; kanıtsız istek gitmez', async () => {
    const calls = recorder();
    server.use(getRevokeMySessionMockHandler((info) => calls.record(info)));
    const user = show('totp');
    const dialog = await open(user);
    expect(dialog.queryByLabelText('Mevcut parolan')).toBeNull();
    await user.click(dialog.getByRole('button', { name: REVOKE }));
    expect(await dialog.findByRole('alert')).toBeTruthy();
    expect(calls.bodies).toEqual([]);
    await user.type(dialog.getByLabelText('Doğrulama kodu'), '123456');
    await user.click(dialog.getByRole('button', { name: REVOKE }));
    await waitFor(() => expect(calls.bodies).toEqual([{ reauth: { totp_code: '123456' } }]));
  });

  it('oturum bu arada kapanmışsa (404) pencere kapanır, ileti ve yenilenen liste', async () => {
    server.use(problem('post', PHONE_PATH, { code: 'not_found', status: 404 }));
    const user = show();
    await submit(user, await open(user));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(
        'Oturumu bulamadık. Kapanmış ya da süresi dolmuş olabilir.',
      ),
    );
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(navigationMock.router.refresh).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(title());
  });

  it.each([
    ['identity.reauth_failed', 403, 'Parola ya da doğrulama kodu hatalı.', 0],
    ['identity.reauth_required', 403, 'kimliğini yeniden doğrulaman gerekiyor', 1],
    ['unauthenticated', 401, 'Oturumun kapanmış.', 1],
  ])('%s: pencere açık kalır, ileti görünür', async (code, status, message, refreshes) => {
    server.use(problem('post', PHONE_PATH, { code, status }));
    const user = show();
    const dialog = await open(user);
    await submit(user, dialog);
    expect((await dialog.findByRole('alert')).textContent).toContain(message);
    expect(screen.queryByText('Oturum kapatıldı.')).toBeNull();
    expect(navigationMock.router.refresh).toHaveBeenCalledTimes(refreshes);
  });

  it('429: ne kadar bekleneceğini söyler, süre dolmadan yeniden göndermez, vazgeçilebilir', async () => {
    const sent = vi.fn();
    server.events.on('request:start', sent);
    onTestFinished(() => server.events.removeListener('request:start', sent));
    server.use(
      problem(
        'post',
        PHONE_PATH,
        { code: 'rate_limited', status: 429 },
        { headers: { 'Retry-After': '720' } },
      ),
    );
    const user = show();
    const dialog = await open(user);
    await submit(user, dialog);
    const alert = await dialog.findByRole('alert');
    expect(alert.textContent).toContain('Çok fazla deneme yaptın. Biraz bekleyip tekrar dene.');
    expect(alert.textContent).toContain('12 dk sonra tekrar dene.');
    const button = dialog.getByRole('button', { name: REVOKE });
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(sent).toHaveBeenCalledTimes(1);
    await user.click(button);
    expect(sent).toHaveBeenCalledTimes(1);
    await user.click(dialog.getByRole('button', { name: 'Vazgeç' }));
    await waitFor(() => expect(document.activeElement).toBe(trigger()));
    expect(navigationMock.router.refresh).not.toHaveBeenCalled();
  });

  it('vazgeçince istek gitmez, odak aynı satırın düğmesine döner', async () => {
    const user = show();
    const dialog = await open(user);
    await user.click(dialog.getByRole('button', { name: 'Vazgeç' }));
    await waitFor(() => expect(document.activeElement).toBe(trigger()));
    expect(navigationMock.router.refresh).not.toHaveBeenCalled();
  });
});

it('güvenlik geçmişi: toplu kapatma okunur adla', () => {
  const event = {
    action: 'identity.session.revoke_others',
    outcome: 'success' as const,
    occurred_at: '2026-12-22T10:00:00Z',
  };
  renderWithProviders(<SecurityEvents first={{ items: [event] }} />);
  expect(screen.getByText(/Diğer oturumları kapatma/)).toBeTruthy();
});

it('güvenlik geçmişi: yeni girişin kapattığı oturum çıkış diye yazılmaz', () => {
  const event = {
    action: 'identity.session.delete_current',
    outcome: 'success' as const,
    occurred_at: '2026-12-22T10:00:00Z',
  };
  const { unmount } = renderWithProviders(
    <SecurityEvents first={{ items: [{ ...event, reason: 'session_replaced' }] }} />,
  );
  expect(screen.getByText(/Oturum kapandı/)).toBeTruthy();
  expect(screen.getByText('Neden: yeni girişte kapandı')).toBeTruthy();
  expect(screen.queryByText(/Çıkış/)).toBeNull();
  unmount();
  // Elle çıkışta neden gelmez.
  renderWithProviders(<SecurityEvents first={{ items: [event] }} />);
  expect(screen.getByText(/Çıkış/)).toBeTruthy();
});
