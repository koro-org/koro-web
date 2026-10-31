import 'server-only';

import type { Instrumentation } from 'next';

import { serverEnv } from '../env';

import type { SentryDsn } from './dsn';
import { type ErrorEvent, scrubEvent } from './scrub';

/**
 * Sunucu tarafı hata takibi (OPS-014; teknik rapor §3.1, §7.7: GlitchTip, Sentry protokolü). SDK yok: Next'in
 * `onRequestError` kancası (`src/instrumentation.ts`) render, route handler, server action ve proxy hatalarını verir;
 * olay burada güvenli alanlardan kurulur, `scrubEvent`'ten (beforeSend) geçer ve Sentry zarfı olarak tek `fetch` ile
 * gider. `KORO_SENTRY_DSN` boşsa tamamen kapalı (ağ isteği yok). Gönderim hatası yutulur (istek etkilenmez), iletide
 * değer yok. Tarayıcı hataları kapsam dışı (CSP + DSN'in tarayıcıya gitmesi gerekir; ayrı iş).
 */

/** Next'in `onRequestError` bağlam argümanı (rota şablonu, tür). */
export type RequestErrorContext = Parameters<Instrumentation.onRequestError>[2];

/** Next'in `onRequestError` istek argümanı; yalnız `method` okunur (yol, başlık ve çerez hiç okunmaz). */
export type ErrorRequest = Readonly<{ method: string }>;

export type ReportDeps = {
  dsn?: SentryDsn;
  environment?: string;
  release?: string;
  fetch?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
};

const MAX_FRAMES = 50;
const SEND_TIMEOUT_MS = 2000;

/** V8 yığın satırı: `at fn (file:line:col)` ya da `at file:line:col`. */
const STACK_LINE = /^\s*at (?:(.+?) \()?(.+?):(\d+):(\d+)\)?$/;

function frames(stack: string | undefined) {
  if (!stack) return undefined;
  const out = [];
  for (const line of stack.split('\n').slice(1)) {
    const m = STACK_LINE.exec(line);
    const file = m?.[2];
    if (!m || !file) continue;
    const [, fn, , lineno, colno] = m;
    out.push({
      function: fn,
      filename: file,
      lineno: Number(lineno),
      colno: Number(colno),
      in_app: !file.includes('node_modules') && !file.startsWith('node:'),
    });
    if (out.length === MAX_FRAMES) break;
  }
  // Sentry çerçeveleri en eskiden en yeniye sıralar.
  return out.length ? { frames: out.reverse() } : undefined;
}

/** Hata ve Next bağlamından olay: yalnız rota şablonu, yöntem, hata adı/iletisi/özeti ve yığın. */
export function buildErrorEvent(
  error: unknown,
  request: ErrorRequest,
  context: Readonly<RequestErrorContext>,
  {
    environment,
    release,
    now = Date.now,
  }: Pick<ReportDeps, 'environment' | 'release' | 'now'> = {},
): ErrorEvent {
  const err =
    error instanceof Error
      ? error
      : new Error(typeof error === 'string' ? error : 'non-error thrown');
  const digest = (err as Error & { digest?: unknown }).digest;
  const tags: Record<string, string> = {
    route: context.routePath,
    route_type: context.routeType,
    router_kind: context.routerKind,
    method: request.method,
  };
  if (context.renderSource) tags.render_source = context.renderSource;
  if (typeof digest === 'string') tags.digest = digest;
  return {
    event_id: crypto.randomUUID().replaceAll('-', ''),
    timestamp: now() / 1000,
    platform: 'node',
    level: 'error',
    logger: 'next.onRequestError',
    server_name: 'koro-web',
    environment,
    release,
    transaction: context.routePath,
    tags,
    exception: {
      values: [{ type: err.name || 'Error', value: err.message, stacktrace: frames(err.stack) }],
    },
  };
}

/** Sentry zarfı (https://develop.sentry.dev/sdk/envelopes/): üst bilgi + öğe başlığı + olay, satır satır. */
export function envelope(event: ErrorEvent, sentAt: Date): string {
  return [
    JSON.stringify({ event_id: event.event_id, sent_at: sentAt.toISOString() }),
    JSON.stringify({ type: 'event' }),
    JSON.stringify(event),
  ].join('\n');
}

function defaultDeps(): ReportDeps {
  const env = serverEnv();
  return { dsn: env.KORO_SENTRY_DSN, environment: env.KORO_SENTRY_ENVIRONMENT };
}

/**
 * `onRequestError`'ın gövdesi. DSN yoksa hiçbir şey yapmaz; varsa olayı kurar, temizler ve gönderir. Asla hata
 * fırlatmaz (env geçersizse de).
 */
export async function reportRequestError(
  error: unknown,
  request: ErrorRequest,
  context: Readonly<RequestErrorContext>,
  deps?: ReportDeps,
): Promise<void> {
  try {
    const d = deps ?? defaultDeps();
    if (!d.dsn) return;
    const event = scrubEvent(buildErrorEvent(error, request, context, d));
    const now = d.now ?? Date.now;
    const res = await (d.fetch ?? fetch)(d.dsn.envelopeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth': `Sentry sentry_version=7, sentry_client=koro-web/1, sentry_key=${d.dsn.publicKey}`,
      },
      body: envelope(event, new Date(now())),
      signal: AbortSignal.timeout(d.timeoutMs ?? SEND_TIMEOUT_MS),
      cache: 'no-store',
    });
    if (!res.ok) console.warn(`error-tracking: olay gönderilemedi (HTTP ${res.status})`);
  } catch {
    console.warn('error-tracking: olay gönderilemedi');
  }
}
