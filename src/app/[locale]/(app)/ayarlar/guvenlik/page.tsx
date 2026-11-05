import { getTranslations } from 'next-intl/server';

import { getCurrentUser } from '@/features/auth/server/current-user';
import { fetchMine } from '@/features/me/server/fetch';
import { MfaSection } from '@/features/security/components/mfa-section';
import { PhoneSection } from '@/features/security/components/phone-section';
import { SecurityEvents } from '@/features/security/components/security-events';
import { SessionsList } from '@/features/security/components/sessions-list';
import { reauthKind } from '@/features/security/reauth-kind';
import { titleMetadata } from '@/i18n/metadata';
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

export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const [t, me, sessions, events] = await Promise.all([
    getTranslations('settings'),
    getCurrentUser(),
    fetchMine<listMySessionsResponse>(getListMySessionsUrl()),
    fetchMine<listMySecurityEventsResponse>(getListMySecurityEventsUrl()),
  ]);
  return (
    <main id="main">
      <h1>{t('sections.security.title')}</h1>
      <MfaSection enabled={me.mfa_enabled} />
      <PhoneSection
        available={me.sms_available}
        phone={me.phone}
        reauth={reauthKind(me.mfa_enabled)}
      />
      <SessionsList first={sessions} />
      <SecurityEvents first={events} />
    </main>
  );
}
