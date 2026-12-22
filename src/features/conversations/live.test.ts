import { describe, expect, it } from 'vitest';

import {
  LIVE_SESSION_ENDED,
  LIVE_STOP_CODES,
  livePath,
  liveUrl,
  parseLiveSignal,
  reconnectDelay,
} from './live';

const ORG = '0192f0a4-0000-7000-8000-0000000000a1';
const C = '0192f0a4-0000-7000-8000-0000000000c1';

describe('canlı sinyal adresi (BE-162b)', () => {
  it('aynı origin, ws/wss, belirteçsiz: sorgu ve parça düşer', () => {
    expect(liveUrl({ kind: 'me' }, 'https://koro.example/mesajlar?durum=open#x')).toBe(
      'wss://koro.example/api/v1/me/conversations/live',
    );
    expect(liveUrl({ kind: 'org', orgId: ORG }, 'http://localhost:3000/sirket')).toBe(
      `ws://localhost:3000/api/v1/orgs/${ORG}/conversations/live`,
    );
  });

  it('şirket kimliği UUID değilse bağlantı yok (yol enjeksiyonu yok)', () => {
    expect(livePath({ kind: 'org', orgId: '../me' })).toBeUndefined();
    expect(liveUrl({ kind: 'org', orgId: 'x?token=1' }, 'https://koro.example/')).toBeUndefined();
  });
});

describe('parseLiveSignal', () => {
  it('Go sinyali: tür + konuşma kimliği (at ve fazlası okunmaz)', () => {
    expect(
      parseLiveSignal(
        JSON.stringify({ type: 'message', conversation_id: C, at: '2026-11-04T10:00:00Z' }),
      ),
    ).toEqual({ type: 'message', conversationId: C });
    expect(parseLiveSignal(JSON.stringify({ type: 'closed', conversation_id: C }))).toEqual({
      type: 'closed',
      conversationId: C,
    });
  });

  it('biçim dışı, bilinmeyen tür, kimliksiz ya da ikili çerçeve yok sayılır', () => {
    for (const data of [
      'not json',
      'null',
      '[]',
      JSON.stringify({ type: 'typing', conversation_id: C }),
      JSON.stringify({ type: 'message' }),
      JSON.stringify({ type: 'message', conversation_id: 'abc' }),
      JSON.stringify({ type: 'message', conversation_id: C, pad: 'x'.repeat(2000) }),
      new ArrayBuffer(8),
    ]) {
      expect(parseLiveSignal(data)).toBeUndefined();
    }
  });
});

describe('yeniden bağlanma', () => {
  it('üstel geri çekilme 1 sn → 60 sn tavan, yarım sarsıntı', () => {
    expect(reconnectDelay(0, () => 0)).toBe(500);
    expect(reconnectDelay(0, () => 1)).toBe(1_000);
    expect(reconnectDelay(3, () => 1)).toBe(8_000);
    expect(reconnectDelay(10, () => 0)).toBe(30_000);
    expect(reconnectDelay(10, () => 1)).toBe(60_000);
    expect(reconnectDelay(5000, () => 1)).toBe(60_000);
  });

  it('4403 (yetki) ve 1008 (kural) yeniden denenmez; 4401 önce oturum denetler (WEB-208)', () => {
    expect([...LIVE_STOP_CODES].sort()).toEqual([1008, 4403]);
    expect(LIVE_SESSION_ENDED).toBe(4401);
    expect(LIVE_STOP_CODES.has(1006)).toBe(false);
    expect(LIVE_STOP_CODES.has(1001)).toBe(false);
  });
});
