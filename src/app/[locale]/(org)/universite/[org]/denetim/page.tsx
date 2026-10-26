import { renderOrgAudit } from '@/features/audit/server/org-audit';
import type { SearchParams } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';

export const generateMetadata = orgTitle('audit');

/** Org'un denetim kaydı (`queryOrgAuditEvents`; ortak `renderOrgAudit`, WEB-014/WEB-011). */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'university');
  return guardOrgPage(async () => renderOrgAudit(ctx, await searchParams));
}
