import type { MouseEvent, ReactNode } from 'react';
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
    prefetch: _prefetch,
    onNavigate,
    ...rest
  }: {
    href: string | { pathname: string; query?: Record<string, string> };
    children: ReactNode;
    target?: string;
    prefetch?: boolean;
    onNavigate?: () => void;
    rel?: string;
    className?: string;
    'aria-label'?: string;
    'aria-current'?: 'page';
  }) {
    // Nesne adresi (`{ pathname, query }`) next-intl gibi sorgu dizgisine çevrilir.
    const url =
      typeof href === 'string'
        ? href
        : `${href.pathname}${href.query && Object.keys(href.query).length > 0 ? `?${new URLSearchParams(href.query).toString()}` : ''}`;
    return (
      <a
        href={url}
        {...rest}
        {...(onNavigate
          ? {
              onClick: (event: MouseEvent) => {
                event.preventDefault(); // jsdom gezinemez.
                onNavigate();
              },
            }
          : {})}
      >
        {children}
      </a>
    );
  },
  getPathname({ href, locale }: { href: string; locale: string }) {
    return locale === 'tr' ? href : `/${locale}${href}`;
  },
};
