import { startEdgeProxy } from './edge-proxy';
import { API_URL, EDGE_PORT, MAILPIT_URL, STORAGE_BUCKETS, STORAGE_URL, WEB_PORT } from './env';

/**
 * Yığının (Go API + Mailpit) hazır olduğunu denetler ve kenar vekilini başlatır. Yığın burada kurulmaz: CI'da
 * `scripts/e2e-real-stack.sh up` (koro-backend `loadtest/compose.yaml` + `e2e-real/compose.yaml`) kurar.
 */
async function expectUp(url: string, what: string) {
  try {
    const response = await fetch(url);
    if (response.ok) return;
    throw new Error(`HTTP ${response.status}`);
  } catch (error) {
    throw new Error(
      `${what} (${url}) hazır değil: ${(error as Error).message}. Önce yığını kur: scripts/e2e-real-stack.sh up`,
    );
  }
}

export default async function globalSetup() {
  await expectUp(`${API_URL}/readyz`, 'Go API');
  await expectUp(`${MAILPIT_URL}/api/v1/info`, 'Mailpit');
  const server = await startEdgeProxy({
    port: EDGE_PORT,
    webPort: WEB_PORT,
    apiUrl: API_URL,
    storageUrl: STORAGE_URL,
    storageBuckets: STORAGE_BUCKETS,
  });
  return async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  };
}
