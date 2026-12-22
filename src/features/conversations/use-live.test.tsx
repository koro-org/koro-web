// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { meLive, orgLive } from '@/test/live';
import { server } from '@/test/msw';

import type { ConversationSurface } from './api';
import type { LiveSignal } from './live';
import { useConversationLive } from './use-live';

const ORG = '0192f0a4-0000-7000-8000-0000000000a1';
const C = '0192f0a4-0000-7000-8000-0000000000c1';

function Probe({
  surface,
  enabled = true,
  onSignal,
  onReconnect,
}: {
  surface: ConversationSurface;
  enabled?: boolean;
  onSignal: (signal: LiveSignal) => void;
  onReconnect?: () => void;
}) {
  const live = useConversationLive(surface, enabled, { onSignal, onReconnect });
  return <p>{live.connected ? 'bağlı' : 'bağlı değil'}</p>;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('useConversationLive (BE-162b)', () => {
  it('aynı origin, belirteçsiz adrese bağlanır; sinyal ayrıştırılıp iletilir, metin yok', async () => {
    const urls: string[] = [];
    server.use(
      meLive.addEventListener('connection', ({ client }) => {
        urls.push(client.url.toString());
        client.send(JSON.stringify({ type: 'message', conversation_id: C, at: 'x' }));
        client.send('bozuk');
      }),
    );
    const onSignal = vi.fn();
    render(<Probe surface={{ kind: 'me' }} onSignal={onSignal} />);
    await waitFor(() => expect(onSignal).toHaveBeenCalledTimes(1));
    expect(onSignal).toHaveBeenCalledWith({ type: 'message', conversationId: C });
    expect(await screen.findByText('bağlı')).toBeTruthy();
    expect(urls).toHaveLength(1);
    const url = new URL(urls[0]!);
    expect(url.pathname).toBe('/api/v1/me/conversations/live');
    expect(url.search).toBe('');
    expect(url.protocol).toBe('ws:');
  });

  it('şirket yüzeyi kendi yoluna; 4403 ile kapanınca yeniden bağlanmaz', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    let connections = 0;
    server.use(
      orgLive.addEventListener('connection', ({ client, params }) => {
        connections += 1;
        expect(params.orgId).toBe(ORG);
        client.close(4403, 'forbidden');
      }),
    );
    render(<Probe surface={{ kind: 'org', orgId: ORG }} onSignal={vi.fn()} />);
    await waitFor(() => expect(connections).toBe(1));
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(connections).toBe(1);
    expect(screen.getByText('bağlı değil')).toBeTruthy();
  });

  it('kopan bağlantı geri çekilmeyle yeniden açılır ve kaçanlar için bir kez yeniden okutur', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    let connections = 0;
    server.use(
      meLive.addEventListener('connection', ({ client }) => {
        connections += 1;
        // Açıldıktan sonra kopar (sunucu yeniden başladı).
        if (connections === 1) setTimeout(() => client.close(4000, 'restart'), 20);
      }),
    );
    const onReconnect = vi.fn();
    render(<Probe surface={{ kind: 'me' }} onSignal={vi.fn()} onReconnect={onReconnect} />);
    await waitFor(() => expect(connections).toBe(2), { timeout: 3_000 });
    await waitFor(() => expect(onReconnect).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('bağlı')).toBeTruthy();
  });

  /** Go'nun 4401'i: ilk `ended` bağlantı açılınca kapanır; oturum denetimi `session` durumunu verir. */
  function sessionEnds(ended: number, session: number) {
    const seen = { connections: 0, probes: 0 };
    server.use(
      meLive.addEventListener('connection', ({ client }) => {
        seen.connections += 1;
        if (seen.connections <= ended) setTimeout(() => client.close(4401, 'unauthenticated'), 20);
      }),
      http.get('*/api/v1/me', () => {
        seen.probes += 1;
        return new HttpResponse(null, { status: session });
      }),
    );
    return seen;
  }

  it('4401: çerez yenilenmiş, oturum açıksa bir kez yeniden bağlanır ve kaçanları okutur (WEB-208)', async () => {
    const seen = sessionEnds(1, 200);
    const onReconnect = vi.fn();
    render(<Probe surface={{ kind: 'me' }} onSignal={vi.fn()} onReconnect={onReconnect} />);
    await waitFor(() => expect(onReconnect).toHaveBeenCalledTimes(1), { timeout: 3_000 });
    expect(await screen.findByText('bağlı')).toBeTruthy();
    expect(seen).toEqual({ connections: 2, probes: 1 });
  });

  it('4401: oturum kapanmışsa yeniden bağlanmaz', async () => {
    const seen = sessionEnds(Infinity, 401);
    render(<Probe surface={{ kind: 'me' }} onSignal={vi.fn()} />);
    await waitFor(() => expect(seen.probes).toBe(1));
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(seen).toEqual({ connections: 1, probes: 1 });
    expect(screen.getByText('bağlı değil')).toBeTruthy();
  });

  it('4401 sürerse döngü yok: tek yeniden bağlanmadan sonra bırakır', async () => {
    const seen = sessionEnds(Infinity, 200);
    render(<Probe surface={{ kind: 'me' }} onSignal={vi.fn()} />);
    await waitFor(() => expect(seen.connections).toBe(2), { timeout: 3_000 });
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(seen).toEqual({ connections: 2, probes: 1 });
    expect(screen.getByText('bağlı değil')).toBeTruthy();
  });

  it('denetim sürerken sekme gizlenirse yeniden bağlanmaz', async () => {
    const seen = sessionEnds(1, 200);
    const { rerender } = render(<Probe surface={{ kind: 'me' }} onSignal={vi.fn()} />);
    await screen.findByText('bağlı');
    await screen.findByText('bağlı değil');
    rerender(<Probe surface={{ kind: 'me' }} enabled={false} onSignal={vi.fn()} />);
    await waitFor(() => expect(seen.probes).toBe(1));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(seen.connections).toBe(1);
  });

  it('kapalıyken (gizli sekme) bağlanmaz; kapanınca bağlantı kapanır', async () => {
    let connections = 0;
    const closed = vi.fn();
    server.use(
      meLive.addEventListener('connection', ({ client }) => {
        connections += 1;
        client.addEventListener('close', closed);
      }),
    );
    const { rerender } = render(
      <Probe surface={{ kind: 'me' }} enabled={false} onSignal={vi.fn()} />,
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(connections).toBe(0);
    rerender(<Probe surface={{ kind: 'me' }} enabled onSignal={vi.fn()} />);
    await waitFor(() => expect(connections).toBe(1));
    rerender(<Probe surface={{ kind: 'me' }} enabled={false} onSignal={vi.fn()} />);
    await waitFor(() => expect(closed).toHaveBeenCalled());
    expect(screen.getByText('bağlı değil')).toBeTruthy();
  });
});
