import { getTranslations } from 'next-intl/server';

import { StudentListView } from '@/features/company-students/components/student-list';
import { companyTitle } from '@/features/company/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  getQueryCompanyGrantedStudentsUrl,
  type queryCompanyGrantedStudentsResponse,
} from '@/lib/api/generated/endpoints/students/students';

export const generateMetadata = companyTitle('students');

/**
 * Erişim izni veren öğrenciler (WEB-013; `queryCompanyGrantedStudents` POST gövdesi, BE-046/BE-128): iletişim talebini
 * kabul eden, doğrulanmış reşit öğrenciler. Kişisel veri: sunucuda önbelleksiz; ada göre arama istemcide, adrese ve istek
 * dizgisine yazılmaz.
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const [t, first] = await Promise.all([
      getTranslations('companyStudents.list'),
      fetchMine<queryCompanyGrantedStudentsResponse>(getQueryCompanyGrantedStudentsUrl(ctx.orgId), {
        search: { limit: ORG_PAGE_SIZE },
      }),
    ]);
    return (
      <main id="main">
        <h1>{t('title')}</h1>
        <p>{t('intro')}</p>
        <StudentListView orgId={ctx.orgId} first={first} />
      </main>
    );
  });
}
