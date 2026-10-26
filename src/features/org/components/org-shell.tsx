import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { PathNav } from '@/components/path-nav';
import { Link } from '@/i18n/navigation';
import { ORG_PANEL_PATHS } from '@/lib/routes';

import { orgNavItems } from '../nav';
import type { OrgContext } from '../server/context';
import { RoleName } from './role-name';

/**
 * Org panelinin çerçevesi (layout): hangi org, oturumdaki kullanıcının rolü (ipucu), org durumu uyarısı, türe göre
 * gezinme. Yönetim rolü taşımayan üyeye yönetim öğeleri gösterilmez ve nedeni yazılır (yetki yine Go'da).
 */
export async function OrgShell({ ctx, children }: { ctx: OrgContext; children: ReactNode }) {
  const t = await getTranslations('org');
  const items = orgNavItems(ctx.kind, ctx.role, ctx.paths).map((item) => ({
    href: item.href,
    label: t(`nav.${item.key}`),
  }));
  return (
    <>
      <div>
        <p>
          <Link href={ORG_PANEL_PATHS[ctx.kind]}>{t(`picker.titles.${ctx.kind}`)}</Link>
        </p>
        <p>
          {t(`kinds.${ctx.kind}`)}: <strong>{ctx.org.name}</strong>
        </p>
        {ctx.role ? (
          <p>
            {t('shell.yourRole')} <RoleName role={ctx.role} />
          </p>
        ) : null}
        {ctx.org.status !== 'active' ? (
          <p role="status">{t(`shell.statuses.${ctx.org.status}`)}</p>
        ) : null}
        {!ctx.management ? <p>{t('shell.notManager')}</p> : null}
      </div>
      <PathNav label={t('nav.label')} items={items} />
      {children}
    </>
  );
}
