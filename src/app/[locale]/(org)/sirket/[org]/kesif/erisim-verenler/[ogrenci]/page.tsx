import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { SectionCard } from '@/components/ui/card';
import {
  CvDownload,
  RevokeAccessForm,
} from '@/features/company-students/components/student-actions';
import { StudentProfile } from '@/features/company-students/components/student-profile';
import { companyTitle } from '@/features/company/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { Link } from '@/i18n/navigation';
import {
  getGetCompanyStudentProfileUrl,
  type getCompanyStudentProfileResponse,
} from '@/lib/api/generated/endpoints/students/students';
import { isUuid } from '@/lib/ids';

export const generateMetadata = companyTitle('student');

/**
 * Düzey 3 öğrenci profili (WEB-013; `getCompanyStudentProfile`): etkin izin yoksa ya da öğrencinin doğrulaması
 * düştüyse Go 404 (bilinmeyen öğrenci gibi). Her okuma denetlenir; sayfa önbelleksiz, başlıkta kişisel veri yok.
 * CV yalnız düğmeyle; erişimi bırakma açık onaylı.
 */
export default async function Page({ params }: OrgRouteParams<{ ogrenci: string }>) {
  const ctx = await openOrgPage(params, 'company');
  const { ogrenci } = await params;
  if (!isUuid(ogrenci)) notFound();
  return guardOrgPage(async () => {
    const [t, profile] = await Promise.all([
      getTranslations('companyStudents.profile'),
      fetchMine<getCompanyStudentProfileResponse>(
        getGetCompanyStudentProfileUrl(ctx.orgId, ogrenci),
      ),
    ]);
    return (
      <main id="main">
        <p>
          <Link href={ctx.paths.company.students}>{t('back')}</Link>
        </p>
        <StudentProfile profile={profile} paths={ctx.paths.company} />
        <SectionCard aria-labelledby="student-cv-title">
          <h2 id="student-cv-title">{t('cv')}</h2>
          {profile.cv.available ? (
            <CvDownload orgId={ctx.orgId} userId={profile.user_id} />
          ) : (
            <p>{t('noCv')}</p>
          )}
        </SectionCard>
        {ctx.management ? <RevokeAccessForm orgId={ctx.orgId} userId={profile.user_id} /> : null}
      </main>
    );
  });
}
