// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { StrictMode, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { InstagramConnectionDTO } from '@/lib/api/generated/model';
import en from '@/messages/en.json';
import tr from '@/messages/tr.json';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { PENDING_CLUB_KEY } from './pending-club';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
const hardNavigate = vi.hoisted(() => vi.fn());
vi.mock('@/lib/hard-navigate', () => ({ hardNavigate }));

const { InstagramConnection } = await import('./components/instagram-connection');
const { DeletionCode } = await import('./components/deletion-code');
const { InstagramReturnView } = await import('./components/instagram-return');

const T = tr.instagram;
const CLUB = '0190a000-0000-7000-8000-0000000152c1';
const API = `/api/v1/orgs/${CLUB}/instagram-connection`;
const PATH = '/instagram-baglantisi';

const NONE: InstagramConnectionDTO = { available: true, status: 'none', reading: false };
const CONNECTED: InstagramConnectionDTO = {
  available: true,
  status: 'connected',
  reading: true,
  username: 'ornek.kulup',
  connected_at: '2026-12-01T09:00:00Z',
  last_read_at: '2026-12-05T13:00:00Z',
};
const BROKEN: InstagramConnectionDTO = {
  ...CONNECTED,
  status: 'broken',
  reading: false,
  ended_reason: 'expired',
};

beforeEach(() => {
  hardNavigate.mockReset();
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('InstagramConnection (kulüp paneli)', () => {
  const show = (connection: InstagramConnectionDTO) =>
    renderWithProviders(<InstagramConnection orgId={CLUB} connection={connection} />);
  const button = (name: string) => screen.queryByRole('button', { name });

  it('özellik kapalıyken bölüm yok; önceden kurulu bağlantı yalnız kaldırılabilir', () => {
    const { container, unmount } = show({ ...NONE, available: false });
    expect(container.textContent).toBe('');
    unmount();
    show({ ...BROKEN, available: false });
    expect(button(T.reconnect)).toBeNull();
    expect(button(T.disconnect)).toBeTruthy();
  });

  it('bağla: izin metni ve aydınlatma bağlantısı düğmeden önce; yalnız kulüp kimliği saklanır', async () => {
    const authorize_url = 'https://www.instagram.com/oauth/authorize?state=gizli-state';
    server.use(
      http.post(`*${API}/authorize`, () =>
        HttpResponse.json({ authorize_url, expires_at: '2026-12-05T13:10:00Z' }),
      ),
    );
    show(NONE);
    const section = screen.getByRole('region', { name: T.title });
    expect(within(section).getByText(T.consent, { exact: false })).toBeTruthy();
    expect(within(section).getByRole('link', { name: T.noticeLink }).getAttribute('href')).toBe(
      '/aydinlatma-metni',
    );
    expect(button(T.disconnect)).toBeNull();
    await userEvent.click(button(T.connect)!);
    await waitFor(() => expect(hardNavigate).toHaveBeenCalledExactlyOnceWith(authorize_url));
    expect({ ...window.sessionStorage }).toEqual({ [PENDING_CLUB_KEY]: CLUB });
  });

  it('başlatılamazsa (503) hata yazar, sayfadan çıkmaz, kayıt bırakmaz', async () => {
    server.use(problem('post', `${API}/authorize`, { code: 'ingest.instagram_off', status: 503 }));
    show(NONE);
    await userEvent.click(button(T.connect)!);
    expect((await screen.findByRole('alert')).textContent).toBe(tr.errors.ingest.instagram_off);
    expect(hardNavigate).not.toHaveBeenCalled();
    expect(window.sessionStorage.length).toBe(0);
  });

  it('bağlı: hesap adı, son okuma; okunmuyorsa söyler', () => {
    const { unmount } = show(CONNECTED);
    expect(screen.getByText('@ornek.kulup')).toBeTruthy();
    expect(screen.getByText(T.status.connected)).toBeTruthy();
    expect(screen.getByText(/^Son okuma: 5 Ara 2026/)).toBeTruthy();
    expect(button(T.connect)).toBeNull();
    unmount();
    show({ ...CONNECTED, reading: false, last_read_at: undefined });
    expect(screen.getByText(T.status.notReading)).toBeTruthy();
    expect(screen.getByText(T.neverRead)).toBeTruthy();
  });

  it.each(Object.keys(T.ended) as (keyof typeof T.ended)[])('kopuk (%s): nedeni yazar', (why) => {
    show({ ...BROKEN, ended_reason: why });
    expect(screen.getByText(T.status.broken)).toBeTruthy();
    expect(screen.getByText(T.ended[why])).toBeTruthy();
    expect(button(T.reconnect)).toBeTruthy();
    expect(button(T.disconnect)).toBeTruthy();
  });

  it('kaldır: onaysız istek gitmez; Instagram izni geri almadıysa ayarları söyler', async () => {
    let calls = 0;
    server.use(
      http.delete(`*${API}`, () => {
        calls += 1;
        return HttpResponse.json({ access_revoked: false });
      }),
    );
    function Page() {
      const [now, setNow] = useState(CONNECTED);
      return (
        <>
          <InstagramConnection orgId={CLUB} connection={now} />
          <button onClick={() => setNow(NONE)}>yenile</button>
        </>
      );
    }
    renderWithProviders(<Page />);
    await userEvent.click(button(T.disconnect)!);
    expect(screen.getByText(T.disconnectConfirm)).toBeTruthy();
    expect(calls).toBe(0);
    const confirm = tr.appShell.actions.confirm.replace('{action}', T.disconnect);
    await userEvent.click(screen.getByRole('button', { name: confirm }));
    await waitFor(() => expect(calls).toBe(1));
    // `router.refresh()` yerine: sunucudan gelen yeni durum.
    await userEvent.click(screen.getByRole('button', { name: 'yenile' }));
    expect((await screen.findByRole('status')).textContent).toBe(T.removed.manual);
    expect(button(T.connect)).toBeTruthy();
  });
});

describe('InstagramReturnView (dönüş sayfası)', () => {
  type Seen = { bodies: unknown[]; urls: string[]; addresses: string[] };
  /** Dönüş adresini ve bekleyen kulübü kurar, sayfayı StrictMode'da (çift efekt) açar. */
  const open = (hash: string, { club = CLUB as string | null } = {}) => {
    if (club) window.sessionStorage.setItem(PENDING_CLUB_KEY, club);
    window.history.replaceState(null, '', `${PATH}${hash}`);
    renderWithProviders(
      <StrictMode>
        <InstagramReturnView />
      </StrictMode>,
    );
  };
  const answer = (respond: () => Response): Seen => {
    const seen: Seen = { bodies: [], urls: [], addresses: [] };
    server.use(
      http.post(`*${API}`, async ({ request }) => {
        seen.addresses.push(window.location.href);
        seen.urls.push(request.url);
        seen.bodies.push(await request.json());
        return respond();
      }),
    );
    return seen;
  };
  const heading = (name: string) => screen.findByRole('heading', { level: 1, name });
  const backHref = () => screen.getByRole('link', { name: T.return.backLink }).getAttribute('href');

  it('kod ve state yalnız gövdede, bir kez; adres istekten önce temiz, iz kalmaz', async () => {
    const seen = answer(() => HttpResponse.json(CONNECTED));
    open('#code=gizli-kod&state=gizli-state');
    await heading(T.return.connectedTitle);
    expect(screen.getByText(/@ornek\.kulup/)).toBeTruthy();
    expect(seen.bodies).toEqual([{ code: 'gizli-kod', state: 'gizli-state' }]);
    expect([...seen.urls, ...seen.addresses, window.location.href].join()).not.toContain('gizli');
    expect(document.documentElement.outerHTML).not.toContain('gizli');
    expect(window.sessionStorage.length).toBe(0);
    expect(backHref()).toBe(`/kulup/${CLUB}/etkinlik-onerileri`);
  });

  it('kullanıcı vazgeçti / Instagram geri çevirdi: istek yok', async () => {
    const seen = answer(() => HttpResponse.json(CONNECTED));
    open('#error=access_denied');
    await heading(T.return.deniedTitle);
    expect(window.location.hash).toBe('');
    expect(seen.bodies).toEqual([]);
  });

  it('kulüp kaydı yoksa (başkasının gönderdiği adres) ya da kod yoksa istek gitmez', async () => {
    const seen = answer(() => HttpResponse.json(CONNECTED));
    open('#code=a&state=b', { club: null });
    await heading(T.return.incompleteTitle);
    expect(backHref()).toBe('/kulup');
    expect(window.location.hash).toBe('');
    expect(seen.bodies).toEqual([]);
  });

  it.each([
    [422, 'ingest.instagram_state_invalid', tr.errors.ingest.instagram_state_invalid],
    [409, 'ingest.instagram_connected_elsewhere', tr.errors.ingest.instagram_connected_elsewhere],
    [409, 'ingest.instagram_other_account', tr.errors.ingest.instagram_other_account],
    [503, 'ingest.instagram_off', tr.errors.ingest.instagram_off],
    [403, 'forbidden', tr.errors.forbidden],
  ])('%i %s: sade metin, yineleme yok', async (status, code, text) => {
    const seen = answer(() =>
      HttpResponse.json(
        { type: `urn:koro:problem:${code}`, code, status },
        { status, headers: { 'Content-Type': 'application/problem+json' } },
      ),
    );
    open('#code=a&state=b');
    await heading(T.return.failedTitle);
    expect(screen.getByText(text)).toBeTruthy();
    expect(seen.bodies).toHaveLength(1);
  });

  it('oturum kapanmış (401): giriş, dönüşte kulübün sayfası; kod taşınmaz', async () => {
    server.use(problem('post', API, { code: 'unauthenticated', status: 401 }));
    open('#code=gizli-kod&state=gizli-state');
    await heading(T.return.signInTitle);
    expect(screen.getByRole('link', { name: T.return.signInLink })).toBeTruthy();
    expect(document.documentElement.outerHTML).not.toContain('gizli');
  });

  it('yanıt gelmedi: yeniden göndermez, bağlantının durumuna bakar', async () => {
    const seen = answer(() => HttpResponse.error());
    server.use(http.get(`*${API}`, () => HttpResponse.json(CONNECTED)));
    open('#code=a&state=b');
    await heading(T.return.connectedTitle);
    expect(seen.bodies).toHaveLength(1);
  });

  it('yanıt gelmedi ve bağlantı kurulmamış: hata', async () => {
    const seen = answer(() => new HttpResponse('<html>', { status: 502 }));
    server.use(http.get(`*${API}`, () => HttpResponse.json(NONE)));
    open('#code=a&state=b');
    await heading(T.return.failedTitle);
    expect(seen.bodies).toHaveLength(1);
  });
});

describe('DeletionCode (veri silme açıklaması)', () => {
  it('geçerli kodu gösterir; biçime uymayan metni yansıtmaz', () => {
    const code = '0f8fad5bd9cb469fa16570867728950e';
    window.history.replaceState(null, '', `/instagram-veri-silme#code=${code}`);
    const { unmount } = renderWithProviders(<DeletionCode />);
    expect(screen.getByText(code)).toBeTruthy();
    expect(screen.getByText(T.deletion.code)).toBeTruthy();
    unmount();
    window.history.replaceState(null, '', '/instagram-veri-silme#code=bizi-ara');
    expect(renderWithProviders(<DeletionCode />).container.textContent).toBe('');
  });
});

it('İngilizce: neden metinleri eksiksiz', () => {
  expect(Object.keys(en.instagram.ended)).toEqual(Object.keys(T.ended));
});
