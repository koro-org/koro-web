import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { LinkList } from '@/components/ui/link-row';
import { AdminPage } from '@/features/admin/components/admin-page';
import { DepartmentListView } from '@/features/admin/directory/components/department-list';
import {
  CreateDepartmentForm,
  CreateFacultyForm,
  EmailDomainForm,
  UpdateUniversityForm,
} from '@/features/admin/directory/components/university-forms';
import { ADMIN_PAGE_SIZE } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { Link } from '@/i18n/navigation';
import {
  type adminListUniversityEmailDomainsResponse,
  getAdminListUniversityEmailDomainsUrl,
  getGetUniversityUrl,
  getListDepartmentsUrl,
  type getUniversityResponse,
  type listDepartmentsResponse,
} from '@/lib/api/generated/endpoints/directory/directory';
import { isUuid } from '@/lib/ids';
import { ADMIN_PATHS, orgPanelPaths } from '@/lib/routes';

export const generateMetadata = adminTitle('university');

/**
 * Üniversitenin dizin kaydı (WEB-015, WEB-020): bilgiler + güncelleme (`adminUpdateUniversity`), fakülteler
 * (`adminCreateFaculty`), bölümler (`listDepartments` + `adminCreateDepartment`), e-posta alan adları
 * (`adminListUniversityEmailDomains` + `adminPutUniversityEmailDomain`). Yolda katalog
 * kimliği (`university_id`); org'un yönetim sayfasına bağlantı `org_id` ile. Public dizin verisi, ama yönetim güncel
 * görsün diye önbelleksiz okunur.
 */
export default async function Page({ params }: AdminRouteParams<{ universite: string }>) {
  await openAdminPage(params);
  const { universite } = await params;
  if (!isUuid(universite)) notFound();
  return guardAdminPage(async () => {
    const [t, university, departments, domains] = await Promise.all([
      getTranslations('admin.universities.detail'),
      fetchMine<getUniversityResponse>(getGetUniversityUrl(universite)),
      fetchMine<listDepartmentsResponse>(
        getListDepartmentsUrl(universite, { limit: ADMIN_PAGE_SIZE }),
      ),
      fetchMine<adminListUniversityEmailDomainsResponse>(
        getAdminListUniversityEmailDomainsUrl(universite),
      ),
    ]);
    const faculties = Object.fromEntries(university.faculties.map((f) => [f.faculty_id, f.name]));
    return (
      <AdminPage
        title={university.name}
        back={{ href: ADMIN_PATHS.universities, label: t('back') }}
      >
        <DescriptionList>
          <dt>{t('yokCode')}</dt>
          <dd>
            <code>{university.yok_code}</code>
          </dd>
          <dt>{t('active')}</dt>
          <dd>{university.is_active ? t('yes') : t('no')}</dd>
        </DescriptionList>
        <LinkList>
          <li>
            <Link href={ADMIN_PATHS.org(university.org_id)}>{t('orgLink')}</Link>
          </li>
          <li>
            <Link href={orgPanelPaths('university', university.org_id).home}>{t('panelLink')}</Link>
          </li>
        </LinkList>
        <UpdateUniversityForm university={university} />
        <section aria-labelledby="admin-university-faculties-title">
          <h2 id="admin-university-faculties-title">{t('faculties')}</h2>
          {university.faculties.length === 0 ? (
            <p>{t('noFaculties')}</p>
          ) : (
            <CardList>
              {university.faculties.map((f) => (
                <CardListItem key={f.faculty_id}>{f.name}</CardListItem>
              ))}
            </CardList>
          )}
          <CreateFacultyForm universityId={university.university_id} />
        </section>
        <SectionCard aria-labelledby="admin-university-departments-title">
          <h2 id="admin-university-departments-title">{t('departments')}</h2>
          <DepartmentListView
            universityId={university.university_id}
            first={departments}
            faculties={faculties}
          />
          <CreateDepartmentForm university={university} />
        </SectionCard>
        <EmailDomainForm universityId={university.university_id} domains={domains.items} />
      </AdminPage>
    );
  });
}
