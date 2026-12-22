import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';

import { AdminShell } from '@/features/admin/components/admin-shell';
import { initLocale, type LocaleParams } from '@/i18n/server';

/**
 * Platform yönetimi (WEB-015; kabuk WEB-095). Kişisel veri: noindex. Oturum yoksa proxy.ts iyimser olarak /giris'e
 * yönlendirir. Kabuk `AdminShell` (`PanelShell`: yan menü, ⌘K, kullanıcı menüsü; site üst çubuğu yok, iki menü üst
 * üste olmaz); gezinme platform rollerine göre yalnız **ipucudur** (`getMe.platform_roles`); yetki, MFA'lı oturum,
 * yeniden doğrulama, break-glass ve dört göz her uçta Go'da. İçerik `SignedInGates` içinde: `StepUpProvider` (Go
 * `authz.mfa_required` → oturumu doğrula, isteği bir kez yinele), `TermsGate` ve `BirthDateGate`.
 */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Layout({ children, params }: LocaleParams & { children: ReactNode }) {
  await initLocale(params);
  return (
    <NextIntlClientProvider>
      <AdminShell>{children}</AdminShell>
    </NextIntlClientProvider>
  );
}
