import { renderCompanyAudit } from '@/features/audit/server/company-audit';
import type { SearchParams } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';

export const generateMetadata = orgTitle('audit');

/**
 * Ayarlar → Denetim kaydı (WEB-013 → WEB-114; `queryOrgAuditEvents`, `renderCompanyAudit`): Go'da yalnız şirket
 * yöneticisi ve sahibine açık (03 §5.21); işe alım rolüne menüde gösterilmez.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => renderCompanyAudit(ctx, await searchParams));
}
