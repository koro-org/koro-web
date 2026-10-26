import type { ReactNode } from 'react';

import { OrgShell } from '@/features/org/components/org-shell';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';

/** Üniversite paneli çerçevesi (WEB-014; WEB-010 iskeleti): org bağlamı ve gezinme. Erişim kararı sayfalarda Go'nun. */
export default async function Layout({
  children,
  params,
}: OrgRouteParams & { children: ReactNode }) {
  const ctx = await openOrgPage(params, 'university');
  return <OrgShell ctx={ctx}>{children}</OrgShell>;
}
