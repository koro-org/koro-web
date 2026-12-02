import type { ReactNode } from 'react';

import { type ButtonVariants, buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { LOGIN_PATH } from '@/lib/routes';

/**
 * Oturum gerektiren eylemin (kayıt ol, katıl, takip et) anonim hâli: girişe, dönüşte bu sayfaya götüren bağlantı.
 * Oturum cookie'si varsa yerine eylemin kendisi çizilir (`RegistrationAction`, `OrgActions`; WEB-005).
 */
export function signInHref(returnPath: string) {
  return { pathname: LOGIN_PATH, query: { next: returnPath } };
}

export function SignInAction({
  returnPath,
  children,
  appearance = { variant: 'outline' },
}: {
  returnPath: string;
  children: ReactNode;
  /** Düğme görünümü; varsayılan ikincil (`outline`). */
  appearance?: ButtonVariants;
}) {
  return (
    <Link href={signInHref(returnPath)} rel="nofollow" className={buttonVariants(appearance)}>
      {children}
    </Link>
  );
}
