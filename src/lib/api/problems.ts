import { problemCodes } from './generated/problem-codes';
import { ApiError } from './http';

/**
 * Hata → kullanıcıya gösterilecek çeviri anahtarı (backend `problems.json` kataloğundan).
 * Sıra: `errors.<code>` (ör. `errors.events.capacity_full`) çevirisi varsa o → durum koduna göre platform
 * kodu (`errors.not_found` …) → `errors.generic`. Ağ hatası `errors.network`.
 * Bilinmeyen (katalogda olmayan) kod hiçbir zaman anahtar olarak kullanılmaz.
 */
const BY_STATUS: Record<number, string> = {
  400: 'bad_request',
  401: 'unauthenticated',
  403: 'forbidden',
  404: 'not_found',
  405: 'method_not_allowed',
  406: 'not_acceptable',
  408: 'request_timeout',
  409: 'conflict',
  410: 'gone',
  412: 'precondition_failed',
  413: 'payload_too_large',
  415: 'unsupported_media_type',
  422: 'validation_failed',
  428: 'precondition_required',
  429: 'rate_limited',
  500: 'internal_error',
  503: 'unavailable',
};

export type HasKey = (key: string) => boolean;

export function problemMessageKey(error: unknown, has: HasKey): string {
  if (!(error instanceof ApiError)) {
    return error instanceof TypeError ? 'errors.network' : 'errors.generic';
  }
  const code = error.code;
  if (code && problemCodes.has(code) && has(`errors.${code}`)) return `errors.${code}`;
  const byStatus = BY_STATUS[error.status];
  if (byStatus && has(`errors.${byStatus}`)) return `errors.${byStatus}`;
  return 'errors.generic';
}
