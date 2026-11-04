import { ws } from 'msw';

/**
 * Konuşmaların gerçek zamanlı sinyali (BE-162b) için MSW WebSocket bağlantıları. `msw.ts`'teki sunucu varsayılan
 * olarak sessiz bağlantıyı kabul eder (işlenmeyen çerçeve testi kırar); sinyal gönderen test kendi dinleyicisini
 * `server.use(meLive.addEventListener('connection', …))` ile ekler.
 */
export const meLive = ws.link('*/api/v1/me/conversations/live');
export const orgLive = ws.link('*/api/v1/orgs/:orgId/conversations/live');

export const quietLive = [
  meLive.addEventListener('connection', () => {}),
  orgLive.addEventListener('connection', () => {}),
];
