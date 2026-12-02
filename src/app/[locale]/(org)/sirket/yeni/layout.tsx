import type { ReactNode } from 'react';

import { OrgSiteFrame } from '@/features/org/components/org-site-frame';

/** Şirket kaydı (WEB-036) kurum panelinin dışında: oturumlu site çerçevesi (WEB-096). */
export default function Layout({ children }: { children: ReactNode }) {
  return <OrgSiteFrame>{children}</OrgSiteFrame>;
}
