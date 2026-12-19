import type { ReactNode } from 'react';

import { getCurrentUser } from '@/features/auth/server/current-user';

import { BirthDateGateView } from './birth-date-gate-view';

/**
 * Doğum tarihi istemi (Q-52, BE-202): Go `getMe.birth_date_required` derse (doğum tarihi olmayan öğrenci; o zamana
 * dek Go hesabı 18 yaşından küçük gibi korur) oturumlu alanın içeriği yerine kapatılamayan istem çizilir; tarih
 * kaydedilince sayfa yenilenir, Go artık istemez, içerik görünür. Kural ve korumalar Go'da; burada yalnız Go'nun
 * cevabı okunur, yaş hesaplanmaz. Koşul kapısının (`TermsGate`) içindedir: önce koşul kabulü, sonra doğum tarihi.
 * Kişisel veri başvuruları ve rızalar istemle örtülmez (`isBirthDateExemptPath`).
 */
export async function BirthDateGate({ children }: { children: ReactNode }) {
  const me = await getCurrentUser();
  // Kayıt bilgileri istemi tarihi de sorar (`SignupDetailsGate`): iki istem ya da iki not üst üste binmesin.
  if (!me.birth_date_required || me.signup_details_unconfirmed) return children;
  return <BirthDateGateView>{children}</BirthDateGateView>;
}
