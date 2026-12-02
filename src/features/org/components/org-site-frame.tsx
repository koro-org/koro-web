import type { ReactNode } from 'react';

import { SignedInShell } from '@/features/auth/components/signed-in-shell';

import { OrgAreaNav } from './org-area-nav';

/**
 * Kurum panelinin dışındaki `(org)` sayfalarının çerçevesi (WEB-096): seçici sayfaları (`/kulup`, `/sirket`,
 * `/universite`) ve şirket kaydı oturumlu site üst çubuğuyla çizilir; kurum paneli `OrgShell`'dedir.
 */
export function OrgSiteFrame({ children }: { children: ReactNode }) {
  return <SignedInShell nav={<OrgAreaNav />}>{children}</SignedInShell>;
}
