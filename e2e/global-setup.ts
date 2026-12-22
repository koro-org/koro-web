import { withLongNames } from './long-names';
import { startMockApi } from './mock-api';

/** API taklidini Playwright koşucusu sürecinde başlatır (Next sunucusu `KORO_API_INTERNAL_URL` ile buraya bağlanır). */
export const MOCK_API_PORT = Number(process.env.E2E_MOCK_API_PORT ?? 4010);
/** Aynı taklit, uzun adlarla (WEB-206; `playwright.config.ts` `longNamesServer`). */
export const LONG_NAMES_API_PORT = MOCK_API_PORT + 1;

export default async function globalSetup() {
  const servers = await Promise.all([
    startMockApi(MOCK_API_PORT),
    startMockApi(LONG_NAMES_API_PORT, withLongNames),
  ]);
  return async () => {
    await Promise.all(
      servers.map((server) => new Promise<void>((resolve) => server.close(() => resolve()))),
    );
  };
}
