import { getTranslations } from 'next-intl/server';

import { StudentListView } from '@/features/company-students/components/student-list';
import { companyTitle } from '@/features/company/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  getListCompanyGrantedStudentsUrl,
  type listCompanyGrantedStudentsResponse,
} from '@/lib/api/generated/endpoints/students/students';

export const generateMetadata = companyTitle('students');

/**
 * Erişim izni veren öğrenciler (WEB-013; `listCompanyGrantedStudents`, BE-046): iletişim talebini kabul eden, doğrulanmış
 * reşit öğrenciler. Kişisel veri: sunucuda önbelleksiz; ada göre arama istemcide, adrese yazılmaz.
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const [t, first] = await Promise.all([
      getTranslations('companyStudents.list'),
      fetchMine<listCompanyGrantedStudentsResponse>(
        getListCompanyGrantedStudentsUrl(ctx.orgId, { limit: ORG_PAGE_SIZE }),
      ),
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
