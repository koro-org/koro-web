'use client';

import { useEffect, useRef, useState } from 'react';

import { sessionAlive } from '@/lib/api/session-alive';

import type { ConversationSurface } from './api';
import {
  LIVE_MAX_FAILURES,
  LIVE_SESSION_ENDED,
  LIVE_STABLE_MS,
  LIVE_STOP_CODES,
  type LiveSignal,
  liveUrl,
  parseLiveSignal,
  reconnectDelay,
} from './live';

/** Sekme görünür mü: ortak kanca (`lib/use-page-visible.ts`); konuşma ekranları buradan da alır. */
export { usePageVisible } from '@/lib/use-page-visible';

type Handlers = {
  /** Go'nun sinyali (içerik yok): ilgili konuşmayı ya da listeyi REST'ten yeniden oku. */
  onSignal: (signal: LiveSignal) => void;
  /** Kopan bağlantı yeniden açıldı: arada kaçan sinyaller için bir kez yeniden oku. */
  onReconnect?: () => void;
};

/**
 * Konuşma sinyalinin WebSocket'i (BE-162b, WEB-056; kurallar `live.ts`). `enabled` iken (sekme görünür) tek bağlantı
 * açar: kişi başı en çok 3 eşzamanlı bağlantı var, gizli sekme bağlantı tutmaz. Kopunca üstel geri çekilmeyle yeniden
 * bağlanır; 4403/1008'de ya da üst üste başarısız el sıkışmalarda bırakır. 4401'de oturum denetlenir, açıksa bir kez
 * yeniden bağlanır (WEB-208). `connected` false iken çağıran yoklama
 * yedeğini çalıştırır. Çevrimiçi olununca beklemeden yeniden dener. Sinyal ve hata loglanmaz.
 */
export function useConversationLive(
  surface: ConversationSurface,
  enabled: boolean,
  handlers: Handlers,
): { connected: boolean } {
  const [connected, setConnected] = useState(false);
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  });
  const orgId = surface.kind === 'org' ? surface.orgId : undefined;

  useEffect(() => {
    if (!enabled || typeof WebSocket === 'undefined') return;
    const url = liveUrl(orgId ? { kind: 'org', orgId } : { kind: 'me' }, window.location.href);
    if (!url) return;
    let socket: WebSocket | undefined;
    let timer: number | undefined;
    let attempt = 0;
    let failures = 0;
    let opened = false;
    let stopped = false;
    let halted = false;
    let renewed = false;

    /** 4401: oturum açıksa yeni çerezle bir kez yeniden bağlan; denetim sürerken başka bağlantı açılmaz. */
    const renew = async (openedAt: number) => {
      halted = true;
      if (renewed && Date.now() - openedAt < LIVE_STABLE_MS) return;
      renewed = true;
      if (!(await sessionAlive()) || stopped) return;
      halted = false;
      connect();
    };

    const connect = () => {
      timer = undefined;
      if (stopped || halted) return;
      let open = false;
      let openedAt = Date.now();
      const ws = new WebSocket(url);
      socket = ws;
      ws.onopen = () => {
        open = true;
        openedAt = Date.now();
        attempt = 0;
        failures = 0;
        setConnected(true);
        if (opened) handlersRef.current.onReconnect?.();
        opened = true;
      };
      ws.onmessage = (event: MessageEvent) => {
        const signal = parseLiveSignal(event.data);
        if (signal) handlersRef.current.onSignal(signal);
      };
      ws.onclose = (event: CloseEvent) => {
        if (socket === ws) socket = undefined;
        setConnected(false);
        if (stopped) return;
        if (event.code === LIVE_SESSION_ENDED) {
          void renew(openedAt);
          return;
        }
        if (LIVE_STOP_CODES.has(event.code)) {
          halted = true;
          return;
        }
        if (!open && ++failures >= LIVE_MAX_FAILURES) {
          halted = true;
          return;
        }
        timer = window.setTimeout(connect, reconnectDelay(attempt++));
      };
    };

    const online = () => {
      if (socket || halted || stopped) return;
      window.clearTimeout(timer);
      attempt = 0;
      connect();
    };

    connect();
    window.addEventListener('online', online);
    return () => {
      stopped = true;
      window.removeEventListener('online', online);
      window.clearTimeout(timer);
      socket?.close(1000);
    };
  }, [enabled, orgId]);

  return { connected: enabled && connected };
}
