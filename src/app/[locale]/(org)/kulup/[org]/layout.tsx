import type { ReactNode } from 'react';

import { OrgShell } from '@/features/org/components/org-shell';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';

/** Kulüp paneli çerçevesi (WEB-010): org bağlamı (`getOrg` + rol ipucu) ve gezinme. Erişim kararı sayfalarda Go'nun. */
export default async function Layout({
  children,
  params,
}: OrgRouteParams & { children: ReactNode }) {
  const ctx = await openOrgPage(params, 'club');
  return <OrgShell ctx={ctx}>{children}</OrgShell>;
}
