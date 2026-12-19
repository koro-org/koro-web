import type { ReactNode } from 'react';

import { getCurrentUser } from '@/features/auth/server/current-user';

import { SignupDetailsGateView } from './signup-details-gate-view';

/**
 * Kayıt bilgileri istemi (BE-269, WEB-150): Go `getMe.signup_details_unconfirmed` derse oturumlu alanın içeriği yerine
 * bir kez ad, soyad, kişi türü (öğrencide eksikse doğum tarihi) gösterilir; onaydan sonra sayfa yenilenir. `TermsGate`
 * içinde (`updateMe` koşul kabulü ister), `BirthDateGate` dışındadır (kişi türü düzelince doğum tarihi gerekmeyebilir).
 */
export async function SignupDetailsGate({ children }: { children: ReactNode }) {
  const me = await getCurrentUser();
  if (!me.signup_details_unconfirmed) return children;
  return (
    <SignupDetailsGateView
      details={{
        first_name: me.first_name,
        last_name: me.last_name,
        signup_persona: me.signup_persona,
        birth_date: me.birth_date,
      }}
    >
      {children}
    </SignupDetailsGateView>
  );
}
