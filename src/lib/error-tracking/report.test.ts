import { describe, expect, it, vi } from 'vitest';

import { parseSentryDsn } from './dsn';
import { buildErrorEvent, envelope, reportRequestError, type RequestErrorContext } from './report';

const DSN = parseSentryDsn('https://pubkey@glitchtip.koro.example/3');
const EMAIL = 'ayse.yilmaz@ogrenci.edu.tr';
const TOKEN = 'u1N5ubT0kenAbCdEfGhIjKlMnOpQrStUvWxYz012345';

const context: RequestErrorContext = {
  routerKind: 'App Router',
  routePath: '/[locale]/(email)/abonelikten-cik/[token]',
  routeType: 'render',
  renderSource: 'react-server-components',
  revalidateReason: undefined,
};

function failing() {
  const err = new Error(`unsubscribe failed for ${EMAIL} at /abonelikten-cik/${TOKEN}?x=1`);
  (err as Error & { digest: string }).digest = '123456';
  return err;
}

describe('buildErrorEvent', () => {
  it('rota şablonu, yöntem, özet ve yığın; istek yolu/başlık/çerez yok', () => {
    const e = buildErrorEvent(failing(), { method: 'GET' }, context, {
      environment: 'staging',
      now: () => 2000,
    });
    expect(e.timestamp).toBe(2);
    expect(e.environment).toBe('staging');
    expect(e.tags).toEqual({
      route: context.routePath,
      route_type: 'render',
      router_kind: 'App Router',
      method: 'GET',
      render_source: 'react-server-components',
      digest: '123456',
    });
    expect(e.exception?.values[0]?.stacktrace?.frames?.length).toBeGreaterThan(0);
    expect(e.request).toBeUndefined();
    expect(e.user).toBeUndefined();
  });

  it('Error olmayan değer de olay olur', () => {
    expect(buildErrorEvent('boom', { method: 'POST' }, context).exception?.values[0]?.value).toBe(
      'boom',
    );
    expect(buildErrorEvent({ a: 1 }, { method: 'POST' }, context).exception?.values[0]?.value).toBe(
      'non-error thrown',
    );
  });
});

describe('reportRequestError', () => {
  it('DSN yoksa ağ isteği yok', async () => {
    const fetch = vi.fn();
    await reportRequestError(failing(), { method: 'GET' }, context, { fetch });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('temizlenmiş olayı zarf olarak gönderir (KVKK: e-posta, belirteç, sorgu yok)', async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 200 }));
    await reportRequestError(failing(), { method: 'GET' }, context, {
      dsn: DSN,
      environment: 'prod',
      fetch: fetch as unknown as typeof globalThis.fetch,
      now: () => 0,
    });
    expect(fetch).toHaveBeenCalledOnce();
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://glitchtip.koro.example/api/3/envelope/');
    expect((init.headers as Record<string, string>)['X-Sentry-Auth']).toContain(
      'sentry_key=pubkey',
    );
    const body = String(init.body);
    const [header, item, payload] = body.split('\n');
    expect(JSON.parse(item ?? '')).toEqual({ type: 'event' });
    expect(JSON.parse(header ?? '').event_id).toBe(JSON.parse(payload ?? '').event_id);
    expect(body).toContain('/[locale]/(email)/abonelikten-cik/[token]');
    expect(body).toContain('"environment":"prod"');
    for (const leak of [EMAIL, TOKEN, '?x=1']) expect(body).not.toContain(leak);
  });

  it('gönderim hatası yutulur, ileti değer taşımaz', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetch = vi.fn(async () => {
      throw new Error(`connect ECONNREFUSED ${EMAIL}`);
    });
    await expect(
      reportRequestError(failing(), { method: 'GET' }, context, {
        dsn: DSN,
        fetch: fetch as unknown as typeof globalThis.fetch,
      }),
    ).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith('error-tracking: olay gönderilemedi');
    warn.mockRestore();
  });
});

describe('envelope', () => {
  it('üç satır: üst bilgi, öğe başlığı, olay', () => {
    const e = buildErrorEvent(new Error('x'), { method: 'GET' }, context);
    const lines = envelope(e, new Date(0)).split('\n');
    expect(lines).toHaveLength(3);
    expect(JSON.parse(lines[0] ?? '')).toEqual({
      event_id: e.event_id,
      sent_at: '1970-01-01T00:00:00.000Z',
    });
  });
});
