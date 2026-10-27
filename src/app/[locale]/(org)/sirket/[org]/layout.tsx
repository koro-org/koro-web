import type { ReactNode } from 'react';

import { OrgShell } from '@/features/org/components/org-shell';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { ProblemAudienceProvider } from '@/lib/api/problem-audience';

/**
 * Şirket paneli çerçevesi (WEB-013): org bağlamı (`getOrg` + rol ipucu) ve gezinme. Erişim kararı sayfalarda Go'nun.
 * Şirket alıcıdır: hata metinleri alıcı dilinden (`buyerErrors.*`, yoksa `errors.*`; WEB-026).
 */
export default async function Layout({
  children,
  params,
}: OrgRouteParams & { children: ReactNode }) {
  const ctx = await openOrgPage(params, 'company');
  return (
    <OrgShell ctx={ctx}>
      <ProblemAudienceProvider audience="buyer">{children}</ProblemAudienceProvider>
    </OrgShell>
  );
}
