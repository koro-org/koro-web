import { DownloadIcon } from 'lucide-react';
import { getFormatter, getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { Ikincil, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import {
  BolumBasligi,
  panelKartClassName,
  yanKartliClassName,
} from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import {
  CvDownload,
  RevokeAccessForm,
} from '@/features/company-students/components/student-actions';
import { StudentProfile } from '@/features/company-students/components/student-profile';
import { companyTitle } from '@/features/company/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardCompanyStudentPage } from '@/features/org/server/guard';
import { Link } from '@/i18n/navigation';
import {
  getGetCompanyStudentProfileUrl,
  type getCompanyStudentProfileResponse,
} from '@/lib/api/generated/endpoints/students/students';
import { isUuid } from '@/lib/ids';
import { cn } from '@/lib/utils';

export const generateMetadata = companyTitle('student');

/**
 * Düzey 3 öğrenci profili (WEB-013 `getCompanyStudentProfile` → WEB-114 koro-design `erisim-verenler.html?durum=ayrinti`):
 * "Erişim verenlere dön", ad, solda profil bölümleri ve CV (yalnız düğmeyle), sağda "Erişim" kartı (erişim tarihi,
 * gizlilik notu, "Mesaj gönder", onaylı "Erişimi bırak"). Etkin izin yoksa ya da öğrenci erişimi kaldırdıysa Go 404
 * (`not-found.tsx`: "Bu öğrenci erişimini kaldırdı."). Her okuma denetlenir; sayfa önbelleksiz, başlıkta kişisel veri yok.
 */
export default async function Page({ params }: OrgRouteParams<{ ogrenci: string }>) {
  const ctx = await openOrgPage(params, 'company');
  const { ogrenci } = await params;
  if (!isUuid(ogrenci)) notFound();
  return guardCompanyStudentPage(ctx.org, async () => {
    const [t, tRoot, format, profile] = await Promise.all([
      getTranslations('companyStudents.profile'),
      getTranslations('companyStudents'),
      getFormatter(),
      fetchMine<getCompanyStudentProfileResponse>(
        getGetCompanyStudentProfileUrl(ctx.orgId, ogrenci),
      ),
    ]);
    return (
      <main id="main">
        <PanelSayfa genis>
          <p className="m-0">
            <Link href={ctx.paths.company.students} className="inline-flex min-h-9 items-center">
              {t('back')}
            </Link>
          </p>
          <PanelBaslik>{`${profile.first_name} ${profile.last_name}`}</PanelBaslik>
          <div className={yanKartliClassName}>
            <div className="flex min-w-0 flex-col gap-6">
              <StudentProfile profile={profile} />
              <section aria-labelledby="ogrenci-cv" className="flex flex-col gap-3">
                <BolumBasligi id="ogrenci-cv">{t('cv')}</BolumBasligi>
                {profile.cv.available ? (
                  <>
                    <div className="flex items-center gap-2 [&_svg]:size-4">
                      <DownloadIcon aria-hidden="true" className="text-muted-foreground" />
                      <CvDownload orgId={ctx.orgId} userId={profile.user_id} />
                    </div>
                    <Ikincil>{t('cvNote')}</Ikincil>
                  </>
                ) : (
                  <p className="m-0">{t('noCv')}</p>
                )}
              </section>
            </div>
            <aside
              aria-labelledby="ogrenci-erisim"
              className={cn(
                panelKartClassName,
                'flex flex-col gap-3 min-[1100px]:sticky min-[1100px]:top-20',
              )}
            >
              <h2 id="ogrenci-erisim" className="m-0 panel-baslik-3">
                {t('access')}
              </h2>
              <Ikincil>
                {t('grantedOn', {
                  date: format.dateTime(new Date(profile.grant.granted_at), { dateStyle: 'long' }),
                })}
              </Ikincil>
              <Ikincil>{tRoot('privacy')}</Ikincil>
              <div className="flex flex-wrap gap-3">
                <Link
                  href={ctx.paths.company.conversations}
                  className={buttonVariants({ size: 'sm' })}
                >
                  {t('message')}
                </Link>
                {ctx.management ? (
                  <RevokeAccessForm orgId={ctx.orgId} userId={profile.user_id} />
                ) : null}
              </div>
              {profile.grant.contact_request_id ? (
                <Link
                  href={ctx.paths.company.contactRequest(profile.grant.contact_request_id)}
                  className="w-fit panel-govde-kucuk"
                >
                  {t('request')}
                </Link>
              ) : null}
            </aside>
          </div>
        </PanelSayfa>
      </main>
    );
  });
}
