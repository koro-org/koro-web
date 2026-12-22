import { isUuid } from '@/lib/ids';

import type { ConversationSurface } from './api';

/**
 * Konuşmaların gerçek zamanlı sinyali (BE-162b; saf, birim testli). Go iki WebSocket açar (OpenAPI dışı gin rotası):
 * öğrenci `/api/v1/me/conversations/live`, şirket `/api/v1/orgs/{org_id}/conversations/live` (liste ucunun yetkisiyle).
 * Bağlantı **aynı origin**dendir ve kimliği oturum cookie'sidir (tarayıcı el sıkışmada kendisi gönderir): adreste
 * belirteç, sorgu dizesi ya da parça yoktur. Sinyal içerik taşımaz: `{type, conversation_id, at}`; istemci konuşmayı ya
 * da listeyi REST'ten yeniden okur (yetki, okunmamış sayıları Go'nun). Sinyaller loglanmaz.
 */
const LIVE_PREFIX = '/api/v1';

/** Yüzeyin WebSocket yolu; şirket kimliği UUID değilse bağlantı yok (`undefined`). */
export function livePath(surface: ConversationSurface): string | undefined {
  if (surface.kind === 'me') return `${LIVE_PREFIX}/me/conversations/live`;
  return isUuid(surface.orgId)
    ? `${LIVE_PREFIX}/orgs/${encodeURIComponent(surface.orgId)}/conversations/live`
    : undefined;
}

/** Sayfanın origin'inde `ws:`/`wss:` adresi (sorgu ve parça yok; CSP `connect-src 'self'`). */
export function liveUrl(surface: ConversationSurface, pageUrl: string): string | undefined {
  const path = livePath(surface);
  if (!path) return undefined;
  const url = new URL(path, pageUrl);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  url.search = '';
  url.hash = '';
  return url.toString();
}

export type LiveSignal = { type: 'message' | 'closed'; conversationId: string };

const SIGNAL_TYPES = new Set<string>(['message', 'closed']);

/** Sinyal çerçevesi en çok bu kadar karakter (Go'nunki ~120); büyüğü yok sayılır. */
const MAX_FRAME = 1024;

/** Go'nun sinyali; biçim dışı ya da bilinmeyen tür `undefined` (yok sayılır, ileride eklenen türler bozmasın). */
export function parseLiveSignal(data: unknown): LiveSignal | undefined {
  if (typeof data !== 'string' || data.length > MAX_FRAME) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(data);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null) return undefined;
  const { type, conversation_id: id } = value as Record<string, unknown>;
  if (typeof type !== 'string' || !SIGNAL_TYPES.has(type)) return undefined;
  if (typeof id !== 'string' || !isUuid(id)) return undefined;
  return { type: type as LiveSignal['type'], conversationId: id };
}

/**
 * Yeniden bağlanmama nedenleri: Go 4403 (yetki gitti: rol alındı, şirket görünmez), 1008 (istemci kuralı çiğnedi; döngü
 * olmasın). Bunlarda yoklama yedeği sürer; sayfa yeniden görünür olunca baştan denenir.
 */
export const LIVE_STOP_CODES: ReadonlySet<number> = new Set([4403, 1008]);

/**
 * Go 4401: bağlantının çerezi artık geçersiz. Oturum kapanmış ya da ikinci adım değiştiği için çerezi yenilenmiş
 * olabilir (WEB-208): oturum denetlenir, açıksa bağlantı bir kez yeniden kurulur. Yeni bağlantı `LIVE_STABLE_MS`
 * dolmadan yine 4401 alırsa bırakılır (döngü olmasın).
 */
export const LIVE_SESSION_ENDED = 4401;
export const LIVE_STABLE_MS = 60_000;

/** Hiç açılmadan üst üste bu kadar başarısız el sıkışmadan sonra bırakılır (Go 401/403/404/429'u kapanış kodu vermez). */
export const LIVE_MAX_FAILURES = 8;

const BASE_MS = 1_000;
const MAX_MS = 60_000;

/**
 * Üstel geri çekilme (1 sn → 60 sn tavan) + yarım sarsıntı: `attempt` 0'dan başlar, gecikme `[tavan/2, tavan]`
 * aralığında (sunucu yeniden başlayınca bütün sekmeler aynı anda gelmesin).
 */
export function reconnectDelay(attempt: number, random: () => number = Math.random): number {
  const cap = Math.min(MAX_MS, BASE_MS * 2 ** Math.max(0, attempt));
  return cap / 2 + (random() * cap) / 2;
}
