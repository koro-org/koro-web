import type { ReactNode } from 'react';

import { Link } from '@/i18n/navigation';
import { LOGIN_PATH } from '@/lib/routes';

/**
 * Oturum gerektiren eylemin (kayıt ol, katıl, takip et) yeri. Public sayfa oturumu bilmez ve önbellekli veriyle
 * render edilir; bu yüzden şimdilik girişe, dönüşte bu sayfaya götüren bağlantıdır. Eylemin kendisi (oturum
 * durumuna göre düğme + Go çağrısı) WEB-004'te bu bileşenin yerine gelir.
 */
export function signInHref(returnPath: string) {
  return { pathname: LOGIN_PATH, query: { next: returnPath } };
}

export function SignInAction({
  returnPath,
  children,
}: {
  returnPath: string;
  children: ReactNode;
}) {
  return (
    <Link href={signInHref(returnPath)} rel="nofollow">
      {children}
    </Link>
  );
}
