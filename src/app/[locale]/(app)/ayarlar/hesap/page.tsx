import { getTranslations } from 'next-intl/server';

import { SectionCard } from '@/components/ui/card';
import { getCurrentUser } from '@/features/auth/server/current-user';
import { EmailChangeForm } from '@/features/settings/components/email-change-form';
import { PasswordChangeForm } from '@/features/settings/components/password-change-form';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';

export const generateMetadata = titleMetadata('settings.sections.account.title');

export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const [t, me] = await Promise.all([getTranslations('settings'), getCurrentUser()]);
  return (
    <main id="main">
      <h1>{t('sections.account.title')}</h1>
      <SectionCard aria-labelledby="email-change-title">
        <h2 id="email-change-title">{t('email.title')}</h2>
        <EmailChangeForm currentEmail={me.email} mfaEnabled={me.mfa_enabled} />
      </SectionCard>
      <SectionCard aria-labelledby="password-change-title">
        <h2 id="password-change-title">{t('password.title')}</h2>
        <PasswordChangeForm mfaEnabled={me.mfa_enabled} />
      </SectionCard>
    </main>
  );
}
