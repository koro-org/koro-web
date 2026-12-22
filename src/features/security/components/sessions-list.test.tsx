// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getRevokeMyOtherSessionsMockHandler } from '@/lib/api/generated/endpoints/identity/identity.msw';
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
