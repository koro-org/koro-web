import 'server-only';

import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { ApiError } from '@/lib/api/server';

import { OrgForbidden } from '../components/org-forbidden';

/**
 * Org paneli sayfasının okuma kapısı (WEB-010). Erişim kararı Go'dadır; burada yalnız cevabı ekrana çevrilir:
 * 403 → anlamlı ekran (`OrgForbidden`: rol yok, MFA gerekli, org askıda …), 404 → `notFound()`. 401 zaten
 * `fetchMine` içinde girişe yönlenir; diğer hatalar hata sınırına (`(org)/error.tsx`) düşer.
 *
 * Kural: bütün okumalar `render` içinde **beklenir**, dönen JSX yalnız sunum yapar (iç bileşen veri çekerse onun
 * hatası buraya ulaşmaz).
 */
export async function guardOrgPage(render: () => Promise<ReactNode>): Promise<ReactNode> {
  try {
    return await render();
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 403) return <OrgForbidden code={error.code} />;
      if (error.status === 404) notFound();
    }
    throw error;
  }
}
