import { getTranslations } from 'next-intl/server';

import { wholePage } from '@/components/shell/whole-page';
import { getCurrentUser } from '@/features/auth/server/current-user';
import { AyarKarti, AyarMetni } from '@/features/me/components/site-page';
import { fetchMine } from '@/features/me/server/fetch';
import { MfaSection } from '@/features/security/components/mfa-section';
import { PhoneSection } from '@/features/security/components/phone-section';
import { SecurityEvents } from '@/features/security/components/security-events';
import { SessionsList } from '@/features/security/components/sessions-list';
import { reauthKind } from '@/features/security/reauth-kind';
import { PasswordSheet } from '@/features/settings/components/password-sheet';
import { SettingsPage } from '@/features/settings/components/settings-page';
import { titleMetadata } from '@/i18n/metadata';
import { PageMessages } from '@/i18n/page-messages';
import { initLocale, type LocaleParams } from '@/i18n/server';
import {
  getListMySecurityEventsUrl,
  type listMySecurityEventsResponse,
} from '@/lib/api/generated/endpoints/audit/audit';
import {
  getListMySessionsUrl,
  type listMySessionsResponse,
} from '@/lib/api/generated/endpoints/identity/identity';

export const generateMetadata = titleMetadata('settings.sections.security.title');

async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const [t, me, sessions, events] = await Promise.all([
    getTranslations('settings'),
    getCurrentUser(),
    fetchMine<listMySessionsResponse>(getListMySessionsUrl()),
    fetchMine<listMySecurityEventsResponse>(getListMySecurityEventsUrl()),
  ]);
  const reauth = reauthKind(me.mfa_enabled);
  // Alanı göndermeyen sürümde `false`: formlar açık kalır, Go'nun 409'u gösterilir.
  const requiredByRole = me.mfa_required_by_role ?? false;
  const smsMfaEnabled = me.phone?.sms_mfa_enabled ?? false;
  return (
    <SettingsPage title={t('sections.security.title')}>
      <AyarKarti id="parola" title={t('password.title')}>
        <AyarMetni>{t('password.intro')}</AyarMetni>
        <PasswordSheet mfaEnabled={me.mfa_enabled} smsMfaEnabled={smsMfaEnabled} />
      </AyarKarti>
      <MfaSection
        enabled={me.mfa_enabled}
        smsMfaEnabled={smsMfaEnabled}
        requiredByRole={requiredByRole}
      />
      <PhoneSection
        available={me.sms_available}
        phone={me.phone}
        reauth={reauth}
        mfaRequiredByRole={requiredByRole}
      />
      <SessionsList first={sessions} reauth={reauth} />
      <PageMessages namespaces={['audit.actions']}>
        <SecurityEvents first={events} />
      </PageMessages>
    </SettingsPage>
  );
}

export default wholePage(Page);
