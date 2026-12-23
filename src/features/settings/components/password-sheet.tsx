'use client';

import { useTranslations } from 'next-intl';

import { KoroSheet, KoroSheetContent, KoroSheetTrigger } from '@/components/koro/koro-sheet';
import { buttonVariants } from '@/components/ui/button';

import { PasswordChangeForm } from './password-change-form';

/**
 * Ayarlar › Güvenlik › Parola (koro-design B24 `#parola-sheet`, WEB-111): "Parolayı değiştir" sheet'te; mevcut
 * parola (ya da TOTP) kanıtı, yeni parola, diğer oturumların kapanacağı notu `PasswordChangeForm`'da.
 */
export function PasswordSheet({
  mfaEnabled,
  smsMfaEnabled,
}: {
  mfaEnabled: boolean;
  smsMfaEnabled: boolean;
}) {
  const t = useTranslations('settings.password');
  return (
    <KoroSheet>
      <KoroSheetTrigger className={buttonVariants({ size: 'sm', className: 'self-start' })}>
        {t('change')}
      </KoroSheetTrigger>
      <KoroSheetContent title={t('change')}>
        <PasswordChangeForm mfaEnabled={mfaEnabled} smsMfaEnabled={smsMfaEnabled} />
      </KoroSheetContent>
    </KoroSheet>
  );
}
