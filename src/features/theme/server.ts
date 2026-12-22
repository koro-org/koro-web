import 'server-only';

import { headers } from 'next/headers';

import { parseThemeCookie, type ThemeChoice } from './theme';

/**
 * İsteğin tema tercihi (WEB-183). Kök layout zaten istek başına çizilir (`connection()`, CSP nonce'u), okuma ek bir
 * dinamiklik getirmez. Çerez başlığından yalnız `koro_tema` (önekli ya da eski adıyla) okunur (`parseThemeCookie`);
 * oturum çerezine dokunulmaz (mimari kural: onu yalnız proxy ve sunucu istemcisi okur, `architecture.test.ts`).
 */
export async function readThemeChoice(): Promise<ThemeChoice> {
  return parseThemeCookie((await headers()).get('cookie'));
}
