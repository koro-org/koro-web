import type { ReactNode } from 'react';

import { type ButtonVariants, buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { LOGIN_PATH } from '@/lib/routes';

/**
 * Oturum gerektiren eylemin (kayıt ol, katıl, takip et) anonim hâli: girişe, dönüşte bu sayfaya götüren bağlantı.
 * Oturum cookie'si varsa yerine eylemin kendisi çizilir (`RegistrationAction`, `OrgActions`; WEB-005).
 */
export function signInHref(returnPath: string) {
  return { pathname: LOGIN_PATH, query: { next: returnPath } };
}

/**
 * Oturum okunurken (`<Suspense>` yedeği) giriş bağlantılarının sınıfı: görünüm ve yer aynı, basılmaz. Yoksa oturumlu
 * okur gerçek eylem gelmeden basınca girişe giderdi (WEB-151). Yalnız betik açıkken: JS kapalı okurda akan içerik hiç
 * yerine konmaz, gördüğü yedektir ve bağlantı çalışır kalmalıdır. `interactivity` (destekleyen tarayıcıda) klavyeyi de
 * kapatır. Bağlantıya ya da onları saran öğeye verilir (ikisi de miras kalır).
 */
export const SESSION_PENDING_CLASS =
  '[@media(scripting:enabled)]:pointer-events-none [@media(scripting:enabled)]:[interactivity:inert]';

export function SignInAction({
  returnPath,
  children,
  pending = false,
  appearance = { variant: 'outline' },
}: {
  returnPath: string;
  children: ReactNode;
  /** `<Suspense>` yedeğinde: oturum belli olana dek etkisiz (`SESSION_PENDING_CLASS`). */
  pending?: boolean;
  /** Düğme görünümü; varsayılan ikincil (`outline`). */
  appearance?: ButtonVariants;
}) {
  return (
    <Link
      href={signInHref(returnPath)}
      rel="nofollow"
      className={cn(buttonVariants(appearance), pending && SESSION_PENDING_CLASS)}
    >
      {children}
    </Link>
  );
}
