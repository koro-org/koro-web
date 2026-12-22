import type { ReactNode } from 'react';

import { ArriveWhole } from './arrive-whole';

/**
 * `loading.tsx` altındaki kişisel alan sayfası tek parça gelir (`ArriveWhole`, WEB-220): `export default wholePage(Page)`.
 * Kurum ve yönetim panellerinin sayfalarında aynı işi `guardPage` yapar. `architecture.test.ts` denetler.
 */
export function wholePage<P>(page: (props: P) => Promise<ReactNode>) {
  return async function Page(props: P) {
    return <ArriveWhole>{await page(props)}</ArriveWhole>;
  };
}
