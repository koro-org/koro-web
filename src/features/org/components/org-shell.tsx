import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { PathNav } from '@/components/path-nav';
import { NavDisclosure } from '@/components/shell/nav-disclosure';
import { PanelFrame } from '@/components/shell/page-container';
import { Badge } from '@/components/ui/badge';
import { Notice } from '@/components/ui/notice';
import { CompanyTaxIdNotice } from '@/features/company/components/company-tax-id-notice';
import { companyTaxIdState } from '@/features/company/tax-id-status';
import { Link } from '@/i18n/navigation';
import { ORG_PANEL_PATHS } from '@/lib/routes';

import { orgNavItems } from '../nav';
import type { OrgContext } from '../server/context';
import { RoleName } from './role-name';

/**
 * Org panelinin çerçevesi (layout): hangi org, oturumdaki kullanıcının rolü (ipucu), org durumu uyarısı (şirketin
 * vergi kimliği incelemesi ya da reddi varsa onun bandı: `CompanyTaxIdNotice`, WEB-091), türe göre
 * gezinme. Yönetim rolü taşımayan üyeye yönetim öğeleri gösterilmez ve nedeni yazılır (yetki yine Go'da). Geniş
 * ekranda yan menü, dar ekranda org bilgisi üstte ve gezinme "Panel menüsü" düğmesinin arkasında (WEB-048).
 */
export async function OrgShell({ ctx, children }: { ctx: OrgContext; children: ReactNode }) {
  const t = await getTranslations('org');
  const items = orgNavItems(ctx.kind, ctx.role, ctx.paths).map((item) => ({
    href: item.href,
    label: t(`nav.${item.key}`),
  }));
  const taxId = companyTaxIdState(ctx.org.status, ctx.org.company);
  return (
    <PanelFrame
      aside={
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1 rounded-lg border bg-card p-4">
            <p className="text-sm">
              <Link href={ORG_PANEL_PATHS[ctx.kind]}>{t(`picker.titles.${ctx.kind}`)}</Link>
            </p>
            <p className="text-sm text-muted-foreground">
              {t(`kinds.${ctx.kind}`)}:{' '}
              <strong className="text-base text-foreground">{ctx.org.name}</strong>
            </p>
            {ctx.role ? (
              <p className="flex flex-wrap items-center gap-1 text-sm">
                {t('shell.yourRole')}{' '}
                <Badge>
                  <RoleName role={ctx.role} />
                </Badge>
              </p>
            ) : null}
          </div>
          {taxId ? (
            <CompanyTaxIdNotice state={taxId} />
          ) : ctx.org.status !== 'active' ? (
            <Notice variant="warning" role="status">
              {t(`shell.statuses.${ctx.org.status}`)}
            </Notice>
          ) : null}
          {!ctx.management ? <Notice>{t('shell.notManager')}</Notice> : null}
          <NavDisclosure label={t('shell.menu')}>
            <PathNav label={t('nav.label')} items={items} variant="vertical" />
          </NavDisclosure>
        </div>
      }
    >
      {children}
    </PanelFrame>
  );
}
