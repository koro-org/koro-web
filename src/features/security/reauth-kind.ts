/**
 * Yeniden doğrulama kanıtının türü (03 §6.2): MFA'sız hesapta parola, MFA'lı hesapta TOTP. Sunucu bileşenleri de
 * çağırır (yönetim/org bağlamı); bu yüzden `'use client'` modülünden (`reauth.tsx`) ayrı. Üretim derlemesinde
 * istemci modülünün işlevi sunucudan çağrılamaz (WEB-048c uçtan uca testi `/admin`'de yakaladı).
 */
export type ReauthKind = 'password' | 'totp';

export function reauthKind(mfaEnabled: boolean): ReauthKind {
  return mfaEnabled ? 'totp' : 'password';
}
