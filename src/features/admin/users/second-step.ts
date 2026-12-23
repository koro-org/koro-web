import type { AdminUserSummaryDTO } from '@/lib/api/generated/model';

/** Açık olan ikinci adımın metni (`admin.users.detail`); hesap özeti ve arama satırı aynı metni gösterir. */
export function secondStep({
  mfa_enabled: app,
  sms_mfa_enabled: sms,
}: Pick<AdminUserSummaryDTO, 'mfa_enabled' | 'sms_mfa_enabled'>) {
  if (app) return sms ? 'mfaBoth' : 'mfaApp';
  return sms ? 'mfaSms' : 'mfaOff';
}
