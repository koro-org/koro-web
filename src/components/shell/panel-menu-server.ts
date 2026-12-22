import 'server-only';

import { headers } from 'next/headers';

import { parsePanelMenuCookie } from './panel-menu';

/**
 * İsteğin yan menü tercihi (WEB-214; tema okuyucusunun eşi, `features/theme/server.ts`). Menü geniş çizilip
 * hidrasyondan sonra daralınca bütün sayfa yana kayıyordu (CLS 0,12–0,16). Çerez başlığından yalnız `koro_panel_menu`
 * ayıklanır; oturum çerezine dokunulmaz (`architecture.test.ts`). Panel düzenleri zaten istek başına çizilir.
 */
export async function readPanelCollapsed(): Promise<boolean> {
  return parsePanelMenuCookie((await headers()).get('cookie'));
}
