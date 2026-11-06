import type { ReactNode } from 'react';
import { vi } from 'vitest';

/**
 * `@/i18n/navigation` taklidi (Next yönlendiricisi testte yok): `vi.mock('@/i18n/navigation', () => navigationMock)`.
 * `router.replace` çağrıları `navigationMock.router.replace` üzerinden denetlenir.
 */
export const navigationMock = {
  router: { replace: vi.fn(), push: vi.fn(), refresh: vi.fn() },
  useRouter() {
    return navigationMock.router;
  },
  Link({
    href,
    children,
    target,
    rel,
  }: {
    href: string;
    children: ReactNode;
    target?: string;
    rel?: string;
  }) {
    return (
      <a href={href} target={target} rel={rel}>
        {children}
      </a>
    );
  },
  getPathname({ href, locale }: { href: string; locale: string }) {
    return locale === 'tr' ? href : `/${locale}${href}`;
  },
};
