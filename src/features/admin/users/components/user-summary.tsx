import { useFormatter, useLocale, useTranslations } from 'next-intl';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { RoleName } from '@/features/org/components/role-name';
import { Link } from '@/i18n/navigation';
import type { AdminUserDTO } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

import { PlatformRoleName } from '../../components/platform-role-name';

/** Dil etiketinin okunur adı ("tr-TR" → "Türkçe"); tanınmayan etiket olduğu gibi. */
function languageName(tag: string, locale: string): string {
  try {
    const [language = tag] = tag.split('-');
    return new Intl.DisplayNames([locale], { type: 'language' }).of(language) ?? tag;
  } catch {
    return tag;
  }
}

/** Açık olan ikinci adım; SMS adımının numarası yanıtta yoktur (BE-311). */
function secondStep({ mfa_enabled: app, sms_mfa_enabled: sms }: AdminUserDTO) {
  if (app) return sms ? 'mfaBoth' : 'mfaApp';
  return sms ? 'mfaSms' : 'mfaOff';
}

/**
 * Hesap özeti (`adminGetUser`; 03 §5.1 `identity.user.read`, 04 §V.5): durum, roller, öğrenci doğrulaması, kulüp dışı
 * üyelikler. Profil içeriği ve kulüp üyeliği **yoktur** (hassas üyelik görünmesin; Go döndürmez); doğum tarihi yalnız
 * DPO'ya. Alanlar Go'nun verdiği gibi gösterilir (maskeliyse maskeli). Sunucuda da istemcide de çizilir.
 */
export function UserSummary({
  user,
  universityName,
}: {
  user: AdminUserDTO;
  /** Öğrenci doğrulamasının üniversitesi (public dizinden; bulunmazsa kimlik gösterilmez). */
  universityName?: string;
}) {
  const t = useTranslations('admin.users.detail');
  const tStatus = useTranslations('admin.users.statuses');
  const tEdu = useTranslations('profile.edu.statuses');
  const tKind = useTranslations('admin.orgKinds');
  const format = useFormatter();
  const locale = useLocale();
  const date = (iso: string) => (
    <time dateTime={iso}>
      {format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' })}
    </time>
  );
  const name = [user.first_name, user.last_name].filter(Boolean).join(' ');
  return (
    <DescriptionList>
      <dt>{t('name')}</dt>
      <dd>{name || t('noName')}</dd>
      {user.email ? (
        <>
          <dt>{t('email')}</dt>
          <dd>{user.email}</dd>
        </>
      ) : null}
      <dt>{t('status')}</dt>
      <dd>
        <Badge variant={statusBadgeVariant(user.status)}>{tStatus(user.status)}</Badge>
      </dd>
      {user.suspended_at ? (
        <>
          <dt>{t('suspendedAt')}</dt>
          <dd>
            {date(user.suspended_at)}
            {user.suspension_reason ? (
              <>
                {' · '}
                <q>{user.suspension_reason}</q>
              </>
            ) : null}
          </dd>
        </>
      ) : null}
      <dt>{t('mfa')}</dt>
      <dd>{t(secondStep(user))}</dd>
      <dt>{t('createdAt')}</dt>
      <dd>{date(user.created_at)}</dd>
      <dt>{t('lastLogin')}</dt>
      <dd>{user.last_login_at ? date(user.last_login_at) : t('never')}</dd>
      <dt>{t('locale')}</dt>
      <dd>{languageName(user.locale, locale)}</dd>
      {user.birth_date ? (
        <>
          <dt>{t('birthDate')}</dt>
          <dd>
            <time dateTime={user.birth_date}>
              {format.dateTime(new Date(`${user.birth_date}T12:00:00Z`), { dateStyle: 'long' })}
            </time>
          </dd>
        </>
      ) : null}
      <dt>{t('student')}</dt>
      <dd>
        {tEdu.has(user.student.status as never)
          ? tEdu(user.student.status as never)
          : user.student.status}
        {universityName ? ` · ${universityName}` : null}
        {user.student.expires_at ? (
          <>
            {' · '}
            {t('expiresAt')} {date(user.student.expires_at)}
          </>
        ) : null}
      </dd>
      <dt>{t('platformRoles')}</dt>
      <dd>
        {user.platform_roles.length === 0
          ? t('none')
          : user.platform_roles.map((role, i) => (
              <span key={role}>
                {i > 0 ? ', ' : null}
                <PlatformRoleName role={role} />
              </span>
            ))}
      </dd>
      <dt>{t('memberships')}</dt>
      <dd>
        {user.memberships.length === 0 ? (
          t('none')
        ) : (
          <CardList>
            {user.memberships.map((m) => (
              <CardListItem key={`${m.org_id}-${m.role}`}>
                <p>
                  <Link href={ADMIN_PATHS.org(m.org_id)}>
                    {tKind.has(m.org_kind as never) ? tKind(m.org_kind as never) : m.org_kind}
                  </Link>{' '}
                  · <RoleName role={m.role} />
                </p>
              </CardListItem>
            ))}
          </CardList>
        )}
        <p>{t('clubsHidden')}</p>
      </dd>
    </DescriptionList>
  );
}
