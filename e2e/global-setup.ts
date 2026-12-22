import { startMockApi } from './mock-api';

/** API taklidini Playwright koşucusu sürecinde başlatır (Next sunucusu `KORO_API_INTERNAL_URL` ile buraya bağlanır). */
export const MOCK_API_PORT = Number(process.env.E2E_MOCK_API_PORT ?? 4010);
/** Aynı taklit, uzun adlarla ve saati durmuş (WEB-206; ayrı süreç, `playwright.config.ts` `longNamesApi`). */
export const LONG_NAMES_API_PORT = MOCK_API_PORT + 1;

export default async function globalSetup() {
  const server = await startMockApi(MOCK_API_PORT);
  return async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  };
}
