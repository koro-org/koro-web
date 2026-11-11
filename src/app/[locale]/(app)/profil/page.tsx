import { getTranslations } from 'next-intl/server';

import { getCurrentUser } from '@/features/auth/server/current-user';
import { loadDepartments, loadSkillCatalog } from '@/features/profile/catalog';
import { AccountForm } from '@/features/profile/components/account-form';
import { Experiences } from '@/features/profile/components/experiences';
import { InterestsForm } from '@/features/profile/components/interests-form';
import { LanguagesForm } from '@/features/profile/components/languages-form';
import { SkillsForm } from '@/features/profile/components/skills-form';
import { StudentProfileForm } from '@/features/profile/components/student-profile-form';
import { VerificationRequired } from '@/features/profile/components/verification-required';
import { loadStudentProfile } from '@/features/profile/server/load';
import { showsStudentSections } from '@/features/profile/student';
import { Link } from '@/i18n/navigation';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';
import { CV_PATH } from '@/lib/routes';

export const generateMetadata = titleMetadata('profile.title');

export default async function Page({ params }: LocaleParams) {
  const locale = await initLocale(params);
  const [t, me, profile] = await Promise.all([
    getTranslations('profile'),
    getCurrentUser(),
    loadStudentProfile(),
  ]);
  const [departments, catalog] = profile
    ? await Promise.all([
        loadDepartments(profile.university.university_id, locale),
        loadSkillCatalog(locale),
      ])
    : [[], []];
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <AccountForm me={me} />
      {profile ? (
        <>
          <StudentProfileForm profile={profile} departments={departments} />
          <InterestsForm interests={profile.interests} />
          <Experiences items={profile.experiences} />
          <LanguagesForm items={profile.languages} />
          <SkillsForm items={profile.skills} catalog={catalog} />
          <p>
            <Link href={CV_PATH}>{t('cvLink')}</Link>
          </p>
        </>
      ) : showsStudentSections(me) ? (
        <VerificationRequired />
      ) : null}
    </main>
  );
}
