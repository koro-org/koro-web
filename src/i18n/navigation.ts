import { createNavigation } from 'next-intl/navigation';

import { routing } from './routing';

/** Dil farkında `Link`, `redirect`, `usePathname`, `useRouter`. Uygulamada `next/link` yerine bunlar kullanılır. */
export const { Link, redirect, permanentRedirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);
