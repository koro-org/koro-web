import { getTranslations } from 'next-intl/server';

import { buttonVariants } from '@/components/ui/button';
import type { SearchParams } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { renderSegmentList } from '@/features/segments/server/pages';
import { Link } from '@/i18n/navigation';

export const generateMetadata = orgTitle('segments');

/**
 * Şirketin kitleleri (`listSegments`; WEB-046, BE-161; WEB-113 P2): liste + "Kitle oluştur" (düzenleyici ayrı sayfa,
 * `paths.newSegment`) ve kitlenin "Duyuru yaz"ın Kime? adımında seçildiğini anlatan cümle (koro-design v1.2,
 * WEB-166). Kapsam, eşik (k ≥ 10) ve hak Go'da.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const t = await getTranslations('segments');
    return renderSegmentList(
      ctx,
      await searchParams,
      null,
      <Link href={ctx.paths.newSegment} className={buttonVariants()}>
        {t('form.createTitle')}
      </Link>,
      t('list.companyIntro'),
    );
  });
}
