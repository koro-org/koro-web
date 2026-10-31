import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { AdminShell } from '@/features/admin/components/admin-shell';
import { SignedInShell } from '@/features/auth/components/signed-in-shell';
import { initLocale, type LocaleParams } from '@/i18n/server';

/**
 * Platform yönetimi (WEB-015). Kişisel veri: noindex. Oturum yoksa proxy.ts iyimser olarak /giris'e yönlendirir.
 * Gezinme platform rollerine göre yalnız **ipucudur** (`getMe.platform_roles`); yetki, MFA'lı oturum, yeniden doğrulama,
 * break-glass ve dört göz her uçta Go'da. `SignedInShell`: `StepUpProvider` (Go `authz.mfa_required` → oturumu doğrula,
 * isteği bir kez yinele) ve `TermsGate`.
 */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Layout({ children, params }: LocaleParams & { children: ReactNode }) {
  await initLocale(params);
  return <SignedInShell aside={<AdminShell />}>{children}</SignedInShell>;
}
