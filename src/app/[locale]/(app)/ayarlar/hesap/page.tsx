import { getFormatter, getTranslations } from 'next-intl/server';

import { wholePage } from '@/components/shell/whole-page';
import { buttonVariants } from '@/components/ui/button';
import { getCurrentUser } from '@/features/auth/server/current-user';
import { AyarKarti, AyarMetni } from '@/features/me/components/site-page';
import { AccountForm } from '@/features/profile/components/account-form';
import { EmailChangeForm } from '@/features/settings/components/email-change-form';
import { SettingsPage } from '@/features/settings/components/settings-page';
import { Link } from '@/i18n/navigation';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';
import { ERASURE_REQUEST_PATH, TERMS_PATH } from '@/lib/routes';
import { cn } from '@/lib/utils';

export const generateMetadata = titleMetadata('settings.sections.account.title');

/**
 * Ayarlar › Hesap (koro-design B23, WEB-111 → WEB-125): Kişisel bilgiler (ad, soyad, doğum tarihi; tarih yazılıysa
 * salt okunur, düzeltme KVKK talebiyle) ve Dil (ayrı kart, D7) tek form, kaydet çubuğuyla (`AccountForm`, A12),
 * Giriş bilgileri (e-posta değişikliği: yeni adrese doğrulama bağlantısı),
 * Kabul ettiğin koşullar (sürüm + tarih; metin `/ayarlar/kullanim-kosullari`), Hesabını kapat (KVKK silme talebi:
 * Kişisel veriler sayfası silme türü seçili açılır, yeniden kimlik doğrulamasıyla). Parola Güvenlik'te.
 */
async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const [t, format, me] = await Promise.all([
    getTranslations('settings'),
    getFormatter(),
    getCurrentUser(),
  ]);
  const terms = me.terms;
  return (
    <SettingsPage title={t('sections.account.title')}>
      <AccountForm me={me} />
      <AyarKarti id="giris-bilgileri" title={t('account.signInTitle')}>
        <EmailChangeForm
          currentEmail={me.email}
          mfaEnabled={me.mfa_enabled}
          smsMfaEnabled={me.phone?.sms_mfa_enabled ?? false}
        />
      </AyarKarti>
      <AyarKarti id="kosullar" title={t('account.termsTitle')}>
        <AyarMetni className="text-base text-foreground">
          <Link
            href={TERMS_PATH}
            className="font-semibold text-primary underline underline-offset-3"
          >
            {t('account.termsLink')}
          </Link>
          {terms.current_version ? ` · ${terms.current_version}` : null}
          {terms.accepted_at
            ? ` · ${format.dateTime(new Date(terms.accepted_at), { dateStyle: 'long' })}`
            : null}
        </AyarMetni>
        {terms.acceptance_required ? <AyarMetni>{t('account.termsPending')}</AyarMetni> : null}
      </AyarKarti>
      <AyarKarti id="hesabi-kapat" title={t('account.closeTitle')} tehlike>
        <AyarMetni>{t('account.closeBody')}</AyarMetni>
        <Link
          href={ERASURE_REQUEST_PATH}
          className={cn(
            buttonVariants({ variant: 'outline', size: 'sm' }),
            'self-start border-destructive text-destructive hover:text-destructive',
          )}
        >
          {t('account.closeButton')}
        </Link>
      </AyarKarti>
    </SettingsPage>
  );
}

export default wholePage(Page);
