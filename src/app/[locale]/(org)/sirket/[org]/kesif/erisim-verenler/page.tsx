import { getTranslations } from 'next-intl/server';

import { Ikincil, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { StudentListView } from '@/features/company-students/components/student-list';
import { companyTitle } from '@/features/company/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardCompanyStudentPage } from '@/features/org/server/guard';
import {
  getQueryCompanyGrantedStudentsUrl,
  type queryCompanyGrantedStudentsResponse,
} from '@/lib/api/generated/endpoints/students/students';

export const generateMetadata = companyTitle('students');

/**
 * Erişim verenler (WEB-013 `queryCompanyGrantedStudents` POST gövdesi, BE-046/BE-128 → WEB-114 koro-design
 * `erisim-verenler.html`): iletişim talebini kabul eden, doğrulanmış reşit öğrenciler; gizlilik notu, ada ya da
 * e-postaya göre arama (adrese ve istek dizgisine yazılmaz), tablo. Kişisel veri: sunucuda önbelleksiz.
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'company');
  return guardCompanyStudentPage(ctx.org, async () => {
    const [t, first] = await Promise.all([
      getTranslations('companyStudents'),
      fetchMine<queryCompanyGrantedStudentsResponse>(getQueryCompanyGrantedStudentsUrl(ctx.orgId), {
        search: { limit: ORG_PAGE_SIZE },
      }),
    ]);
    return (
      <main id="main">
        <PanelSayfa genis>
          <PanelBaslik>{t('list.title')}</PanelBaslik>
          <Ikincil>{t('privacy')}</Ikincil>
          <StudentListView orgId={ctx.orgId} first={first} />
        </PanelSayfa>
      </main>
    );
  });
}
