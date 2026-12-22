import 'server-only';

import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { Ikincil, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { BosDurum } from '@/components/koro/bos-durum';
import { buttonVariants } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { companyAdminHint } from '@/features/company/roles';
import { fetchMine } from '@/features/me/server/fetch';
import { ORG_PAGE_SIZE, type SearchParams } from '@/features/org/list';
import type { OrgContext } from '@/features/org/server/context';
import { Link } from '@/i18n/navigation';
import { PageMessages } from '@/i18n/panel-messages';
import {
  getQueryOrgAuditEventsUrl,
  type queryOrgAuditEventsResponse,
} from '@/lib/api/generated/endpoints/audit/audit';

import { CompanyAuditTable } from '../components/company-audit-table';
import { auditFilter, orgAuditSearch, todayIn } from '../filters';

/**
 * Ayarlar → Denetim kaydı (WEB-013 `renderOrgAudit` → WEB-114 koro-design `ayarlar.html` `adim=denetim`): başlık
 * "Ayarlar", tablo ve not. Prototipte süzgeç formu yok; adresteki aralık/eylem parametresi okunmaya devam eder (Go'nun
 * aralık hatası sayfayı düşürmez, varsayılan aralığa döner). Go'da yalnız şirket yöneticisi ve sahibine açık (03 §5.21):
 * recruiter'a "yalnız şirket yöneticilerine açık". Bileşen değil işlevdir: okuma sayfanın `guardOrgPage`'i içinde.
 */
export async function renderCompanyAudit(
  ctx: OrgContext,
  search: SearchParams,
): Promise<ReactNode> {
  const t = await getTranslations('company.settings');
  if (!companyAdminHint(ctx.role)) {
    return (
      <main id="main">
        <PanelSayfa genis>
          <PanelBaslik>{t('title')}</PanelBaslik>
          <BosDurum
            kind="start"
            title={t('audit.adminOnly')}
            description={t('adminOnlyBody')}
            action={
              <Link href={ctx.paths.profile} className={buttonVariants({ size: 'sm' })}>
                {t('backToProfile')}
              </Link>
            }
          />
        </PanelSayfa>
      </main>
    );
  }
  const today = todayIn(new Date());
  let filter = auditFilter(search, today);
  const read = (f: typeof filter) =>
    fetchMine<queryOrgAuditEventsResponse>(getQueryOrgAuditEventsUrl(ctx.orgId), {
      search: orgAuditSearch(f, ORG_PAGE_SIZE),
      missing: ['audit.invalid_range'],
    });
  let first = await read(filter);
  if (!first) {
    filter = { ...auditFilter({}, today), invalid: true };
    first = await read(filter);
  }
  const tAudit = await getTranslations('audit');
  return (
    <main id="main">
      <PanelSayfa genis>
        <PanelBaslik>{t('title')}</PanelBaslik>
        {filter.invalid ? (
          <Notice role="alert" variant="destructive">
            {tAudit('invalidRange')}
          </Notice>
        ) : null}
        {first ? (
          <PageMessages namespaces={['audit.actions', 'audit.resources']}>
            <CompanyAuditTable
              key={`${filter.from}|${filter.to}|${filter.action ?? ''}`}
              orgId={ctx.orgId}
              query={{ from: filter.from, to: filter.to, action: filter.action }}
              first={first}
            />
          </PageMessages>
        ) : null}
        <Ikincil>{t('audit.footnote')}</Ikincil>
      </PanelSayfa>
    </main>
  );
}
