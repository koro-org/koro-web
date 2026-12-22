import { getTranslations } from 'next-intl/server';

import { wholePage } from '@/components/shell/whole-page';
import { buttonVariants } from '@/components/ui/button';
import { getCurrentUser } from '@/features/auth/server/current-user';
import { SAYFA_GENISLIGI } from '@/features/me/components/site-page';
import { loadDepartments, loadSkillCatalog } from '@/features/profile/catalog';
import { Experiences } from '@/features/profile/components/experiences';
import { InterestsForm } from '@/features/profile/components/interests-form';
import { LanguagesForm } from '@/features/profile/components/languages-form';
import { ProfileEditSheet } from '@/features/profile/components/profile-edit-sheet';
import {
  ProfileFold,
  ProfileLinkRow,
  ProfileTop,
  VerificationRow,
} from '@/features/profile/components/profile-sections';
import { SkillsForm } from '@/features/profile/components/skills-form';
import { loadStudentProfile } from '@/features/profile/server/load';
import { showsStudentSections } from '@/features/profile/student';
import { Link } from '@/i18n/navigation';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';
import {
  ACCOUNT_SETTINGS_PATH,
  CV_PATH,
  EDU_VERIFICATION_PATH,
  PRIVACY_SETTINGS_PATH,
} from '@/lib/routes';

export const generateMetadata = titleMetadata('profile.title');

/**
 * Profil (koro-design B21, WEB-111): ad, üniversite + doğrulama tiki (ya da "Doğrulama süresi doldu"), bölüm · sınıf,
 * başlık, tamamlanan bölüm sayısı; tek birincil eylem "Profili düzenle" (sheet), doğrulanmamışta "Öğrenciliğini
 * doğrula". İlgi alanları kutusu, katlanan bölümler (Hakkında ve eğitim açık; Deneyimler, Beceriler ve diller, CV),
 * Gizlilik ve Ayarlar bağlantıları. Ad ve hesap bilgileri Ayarlar › Hesap'ta. Doğrulanmamış öğrenci yalnız başlığı ve
 * doğrulama satırını görür (öğrenci uçları Go'da `students.verification_required`).
 */
async function Page({ params }: LocaleParams) {
  const locale = await initLocale(params);
  const [t, tStudent, tDegree, me, profile] = await Promise.all([
    getTranslations('profile'),
    getTranslations('profile.student'),
    getTranslations('profile.degreeLevels'),
    getCurrentUser(),
    loadStudentProfile(),
  ]);
  const [departments, catalog] = profile
    ? await Promise.all([
        loadDepartments(profile.university.university_id, locale),
        loadSkillCatalog(locale),
      ])
    : [[], []];
  const name = `${me.first_name} ${me.last_name}`.trim();
  const student = showsStudentSections(me);
  const verification = me.student.status;
  const subline = profile
    ? [
        profile.department?.name,
        profile.class_year ? tStudent('classYearOption', { year: profile.class_year }) : undefined,
      ]
        .filter(Boolean)
        .join(' · ')
    : undefined;
  return (
    <main id="main" className={SAYFA_GENISLIGI.form}>
      <ProfileTop
        name={name}
        university={profile?.university.name}
        verification={verification}
        subline={subline || undefined}
        headline={profile?.headline}
        completed={
          profile
            ? { count: profile.completed_sections.length, total: profile.total_sections }
            : undefined
        }
        action={
          profile ? (
            <ProfileEditSheet profile={profile} departments={departments} />
          ) : student ? (
            <Link href={EDU_VERIFICATION_PATH} className={buttonVariants()}>
              {t('page.verify')}
            </Link>
          ) : null
        }
      />
      {student && !profile ? (
        <>
          <VerificationRow
            text={t('page.notVerified')}
            href={EDU_VERIFICATION_PATH}
            label={t('page.verifyShort')}
          />
          <p className="text-sm text-muted-foreground">{t('page.notVerifiedHelp')}</p>
        </>
      ) : null}
      {profile && verification === 'lapsed' ? (
        <VerificationRow
          text={t('page.lapsed')}
          href={EDU_VERIFICATION_PATH}
          label={t('page.renew')}
          warning
        />
      ) : null}
      {profile ? (
        <>
          <InterestsForm interests={profile.interests} />
          <div className="mt-6 border-t">
            <ProfileFold title={t('page.aboutSection')} open>
              {profile.about ? (
                <p dir="auto" className="m-0 whitespace-pre-wrap">
                  {profile.about}
                </p>
              ) : (
                <div className="flex flex-col items-start gap-3">
                  <p className="m-0 text-muted-foreground">{t('page.aboutEmpty')}</p>
                  <ProfileEditSheet
                    profile={profile}
                    departments={departments}
                    label={t('page.aboutWrite')}
                    appearance={{ variant: 'secondary', size: 'sm' }}
                  />
                </div>
              )}
              <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-[15px] [&_dd]:m-0 [&_dd]:text-end [&_dd]:font-semibold [&_dt]:font-normal [&_dt]:text-muted-foreground">
                <dt>{tStudent('city')}</dt>
                <dd>{profile.city || '—'}</dd>
                <dt>{t('page.degree')}</dt>
                <dd>{tDegree(profile.degree_level)}</dd>
                <dt>{tStudent('expectedGraduation')}</dt>
                <dd>{profile.expected_graduation || '—'}</dd>
              </dl>
            </ProfileFold>
            <ProfileFold title={t('page.experiencesSection')}>
              <Experiences items={profile.experiences} />
            </ProfileFold>
            <ProfileFold title={t('page.skillsSection')}>
              <SkillsForm items={profile.skills} catalog={catalog} />
              <LanguagesForm items={profile.languages} />
            </ProfileFold>
            <ProfileFold title={t('page.cvSection')}>
              <p className="m-0 text-muted-foreground">
                {profile.cvs.length > 0
                  ? t('page.cvCount', { count: profile.cvs.length })
                  : t('page.cvEmpty')}
              </p>
              <Link
                href={CV_PATH}
                className={buttonVariants({
                  variant: 'secondary',
                  size: 'sm',
                  className: 'self-start',
                })}
              >
                {t('page.cvUpload')}
              </Link>
            </ProfileFold>
          </div>
        </>
      ) : null}
      {student ? (
        <ProfileLinkRow
          href={PRIVACY_SETTINGS_PATH}
          label={t('page.privacyRow')}
          target={t('page.privacyTarget')}
        />
      ) : null}
      <ProfileLinkRow
        href={ACCOUNT_SETTINGS_PATH}
        label={t('page.settingsRow')}
        target={t('page.settingsTarget')}
      />
    </main>
  );
}

export default wholePage(Page);
