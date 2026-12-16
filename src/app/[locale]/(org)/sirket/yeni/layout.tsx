import type { ReactNode } from 'react';

import { OrgPlainFrame } from '@/features/org/components/org-site-frame';

/** Şirket kaydı (WEB-036) kurum panelinin dışında: yalın üst çubuk (koro-design#3 D12; `basvuru.html` `p5-ust`). */
export default function Layout({ children }: { children: ReactNode }) {
  return <OrgPlainFrame>{children}</OrgPlainFrame>;
}
