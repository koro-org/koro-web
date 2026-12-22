import { getFormatter, getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { ArriveWhole } from '@/components/shell/arrive-whole';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import { Notice } from '@/components/ui/notice';
import { areaLinks } from '@/features/auth/areas';
import { MANAGER_ROLES } from '@/features/org/roles';
import { ForYou } from '@/features/recommendations/components/for-you';
import { Link } from '@/i18n/navigation';
import type { MeDTO, MyEduVerificationDTO } from '@/lib/api/generated/model';
import {
  ACCESS_GRANTS_PATH,
  ADMIN_PATH,
  ACCOUNT_SETTINGS_PATH,
  COMPANY_CREATE_PATH,
  CV_PATH,
  DATA_REQUESTS_PATH,
  EDU_VERIFICATION_PATH,
  PRIVACY_SETTINGS_PATH,
  PROFILE_PATH,
  SECURITY_PATH,
  SETTINGS_PATH,
} from '@/lib/routes';

import { showsStudentSections } from '../student';
import { StudentSummary } from './student-summary';

/**
 * Panel özeti (`getMe` + öğrenci doğrulaması): öğrencide kayıt/talep/gizlilik özeti (`StudentSummary`, kendi delikleri),
 * kim olduğun, e-posta ve öğrenci doğrulaması, iki adımlı doğrulama,
 * doğrulanmış öğrencide "Senin için" önerileri (BE-174; kendi deliğinde, Go 403/hata → bölüm yok), hızlı bağlantılar
 * (platform rolü varsa yönetim paneli). Yalnız gösterim; menü ipuçları (`capabilities`) yetki sayılmaz, her eylemi Go denetler.
 *
 * Kurum geçişi (WEB-178, UX `sirket-kurum-paneli`): yönetim rolü taşıdığın her kurum türü için hızlı bağlantıların
 * başında "Kulübünü yönet" / "Şirket paneline git" / "Üniversite paneline git" (hesap menüsüyle aynı ipucu, `areaLinks`;
 * tek kurumda seçici doğrudan o kurumun paneline gider). Yeni şirket kaydı ızgaranın altında ikincil bağlantı.
 */
export async function Dashboard({ me, edu }: { me: MeDTO; edu: MyEduVerificationDTO | null }) {
  const [t, format] = await Promise.all([getTranslations('profile.dashboard'), getFormatter()]);
  const date = (value: string) => format.dateTime(new Date(value), { dateStyle: 'medium' });
  const isStudent = showsStudentSections(me);
  const needsVerification = isStudent && me.student.status !== 'verified';
  const pendingDocument = edu?.status === 'pending' || !!edu?.pending_document;
  const summary = isStudent ? <StudentSummary isMinor={me.is_minor} /> : null;
  const orgAreas = areaLinks(me).flatMap((area) =>
    area.key === 'admin' ? [] : [{ ...area, kind: area.key }],
  );
  const managed = (kind: keyof typeof MANAGER_ROLES) =>
    me.memberships.filter(
      (m) => m.org_kind === kind && (MANAGER_ROLES[kind] as readonly string[]).includes(m.role),
    ).length;
  return (
    <>
      <p className="text-lg text-muted-foreground">{t('greeting', { name: me.first_name })}</p>
      {needsVerification ? null : summary}
      <SectionCard aria-labelledby="dashboard-account">
        <h2 id="dashboard-account">{t('accountTitle')}</h2>
        <DescriptionList>
          <dt>{t('emailStatus')}</dt>
          <dd>
            <Badge variant={me.email_verified_at ? 'success' : 'warning'}>
              {me.email_verified_at
                ? t('emailVerified', { date: date(me.email_verified_at) })
                : t('emailNotVerified')}
            </Badge>
          </dd>
          {isStudent ? (
            <>
              <dt>{t('studentTitle')}</dt>
              <dd>
                {t(`studentStatus.${me.student.status}`)}
                {edu?.status === 'verified' && edu.expires_at
                  ? ` ${t('studentExpires', { date: date(edu.expires_at) })}`
                  : null}
                {pendingDocument ? <Notice className="mt-2">{t('studentPending')}</Notice> : null}
                {needsVerification ? (
                  <>
                    <p className="mt-1 text-sm">{t('studentFeatures')}</p>
                    <Link
                      href={EDU_VERIFICATION_PATH}
                      className={buttonVariants({ className: 'mt-2' })}
                    >
                      {pendingDocument ? t('studentTrack') : t('studentVerifyLink')}
                    </Link>
                  </>
                ) : null}
              </dd>
            </>
          ) : null}
          <dt>{t('name')}</dt>
          <dd>
            {me.first_name} {me.last_name}
          </dd>
          <dt>{t('email')}</dt>
          <dd>{me.email}</dd>
          <dt>{t('mfa')}</dt>
          <dd>
            <Badge variant={me.mfa_enabled ? 'success' : 'warning'}>
              {me.mfa_enabled ? t('mfaOn') : t('mfaOff')}
            </Badge>{' '}
            <Link href={SECURITY_PATH}>{t('mfaLink')}</Link>
          </dd>
        </DescriptionList>
      </SectionCard>
      {needsVerification ? summary : null}
      {/* Öneri ucu yalnız doğrulanmış öğrenciye açık (diğerine Go 403); ipucu yalnız gereksiz isteği önler. */}
      {me.student.status === 'verified' ? (
        <Suspense fallback={<div hidden data-uzunluk="belirsiz" />}>
          <ArriveWhole>
            <ForYou />
          </ArriveWhole>
        </Suspense>
      ) : null}
      <nav aria-labelledby="dashboard-links">
        <h2 id="dashboard-links">{t('linksTitle')}</h2>
        <ul className="grid list-none gap-2 p-0 sm:grid-cols-2 lg:grid-cols-3 [&_a]:flex [&_a]:min-h-11 [&_a]:items-center [&_a]:rounded-lg [&_a]:border [&_a]:bg-card [&_a]:px-4 [&_a]:py-3 [&_a]:font-medium [&_a]:no-underline [&_a:hover]:bg-accent">
          {orgAreas.map((area) => (
            <li key={area.kind}>
              <Link href={area.href}>
                {t(`links.orgPanel.${area.kind}`, { count: managed(area.kind) })}
              </Link>
            </li>
          ))}
          <li>
            <Link href={PROFILE_PATH}>{t('links.profile')}</Link>
          </li>
          {isStudent ? (
            <>
              <li>
                <Link href={CV_PATH}>{t('links.cv')}</Link>
              </li>
              {!needsVerification ? (
                <li>
                  <Link href={EDU_VERIFICATION_PATH}>{t('links.edu')}</Link>
                </li>
              ) : null}
              <li>
                <Link href={PRIVACY_SETTINGS_PATH}>{t('links.privacy')}</Link>
              </li>
              <li>
                <Link href={ACCESS_GRANTS_PATH}>{t('links.accessGrants')}</Link>
              </li>
            </>
          ) : null}
          <li>
            <Link href={ACCOUNT_SETTINGS_PATH}>{t('links.account')}</Link>
          </li>
          <li>
            <Link href={SECURITY_PATH}>{t('links.security')}</Link>
          </li>
          <li>
            <Link href={DATA_REQUESTS_PATH}>{t('links.kvkk')}</Link>
          </li>
          <li>
            <Link href={SETTINGS_PATH}>{t('links.settings')}</Link>
          </li>
          {/* Platform rolü yalnız menü ipucu: yönetim paneli her istekte Go'nun kararını çizer (WEB-015). */}
          {me.platform_roles.length > 0 ? (
            <li>
              <Link href={ADMIN_PATH}>{t('links.admin')}</Link>
            </li>
          ) : null}
        </ul>
        {/* Şirket kaydı (WEB-036) ipucu: reşit ve platform rolü olmayan hesaba (03 k-cmp); karar Go'da. Kurum
            geçişinin önüne geçmesin diye ızgaranın dışında, ikincil bağlantı (WEB-178). */}
        {!me.is_minor && me.platform_roles.length === 0 ? (
          <p className="mt-3 mb-0 text-sm">
            <Link href={COMPANY_CREATE_PATH}>{t('links.createCompany')}</Link>
          </p>
        ) : null}
      </nav>
    </>
  );
}
