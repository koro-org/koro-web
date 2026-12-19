import 'server-only';

import type { ReactNode } from 'react';

import type { OrgPublicDTO } from '@/lib/api/generated/model';
import { guardPage } from '@/lib/api/page-guard';
import { ProblemBoundary } from '@/lib/api/problem-boundary';

import { OrgForbidden, StudentDataSuspended } from '../components/org-forbidden';

/**
 * Org paneli sayfasının okuma kapısı (WEB-010; ortak kalıp `guardPage`): 403 → anlamlı ekran (`OrgForbidden`: rol yok,
 * MFA gerekli, org askıda …), 404 → `notFound()`. Bütün okumalar `render` içinde beklenir.
 */
export async function guardOrgPage(render: () => Promise<ReactNode>): Promise<ReactNode> {
  return guardPage(render, (code) => <OrgForbidden code={code} />);
}

/**
 * Şirketin Keşif ve Mesajlar sayfaları (BE-245). Askı bilgisi Go'dan geldiyse öğrenci verisi istenmez,
 * tarayıcıdaki arama formu da açılmaz. Durum sonradan değişebilir: her okumada karar yine Go'nun.
 */
export async function guardCompanyStudentPage(
  org: Pick<OrgPublicDTO, 'org_id' | 'status'>,
  render: () => Promise<ReactNode>,
): Promise<ReactNode> {
  if (org.status === 'suspended') return <StudentDataSuspended />;
  return guardPage(
    async () => (
      <ProblemBoundary
        key={org.org_id}
        status={403}
        code="orgs.org_suspended"
        fallback={<StudentDataSuspended />}
      >
        {await render()}
      </ProblemBoundary>
    ),
    (code) =>
      code === 'orgs.org_suspended' ? <StudentDataSuspended /> : <OrgForbidden code={code} />,
  );
}
