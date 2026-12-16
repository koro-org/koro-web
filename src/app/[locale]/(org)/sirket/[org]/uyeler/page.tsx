import { getTranslations } from 'next-intl/server';

import { Ikincil, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { companyAdminHint } from '@/features/company/roles';
import { fetchMine } from '@/features/me/server/fetch';
import { CompanyMemberTable, InviteSheet } from '@/features/members/components/company-team';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  getListOrgMembersUrl,
  type listOrgMembersResponse,
} from '@/lib/api/generated/endpoints/orgs/orgs';

export const generateMetadata = orgTitle('members');

/**
 * Ayarlar → Ekip (WEB-013 → WEB-114 koro-design `ayarlar.html` `adim=uyeler`): yöneticiye "Davet et" (yan panel) +
 * etkin üyeler tablosu (rol değişikliği ve çıkarma onay penceresinde; sahip satırında eylem yok), recruiter'a eylemsiz
 * tablo + "Ekibi yalnız şirket yöneticileri yönetir." Eski durum/rol süzgeçleri prototipte yok (kaldırıldı).
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const filter = { status: 'active' as const };
    const [t, first] = await Promise.all([
      getTranslations('company.settings'),
      fetchMine<listOrgMembersResponse>(
        getListOrgMembersUrl(ctx.orgId, { ...filter, limit: ORG_PAGE_SIZE }),
      ),
    ]);
    const manage = companyAdminHint(ctx.role);
    return (
      <main id="main">
        <PanelSayfa genis>
          <PanelBaslik sag={manage ? <InviteSheet orgId={ctx.orgId} /> : undefined}>
            {t('title')}
          </PanelBaslik>
          <CompanyMemberTable
            orgId={ctx.orgId}
            userId={ctx.userId}
            actor={{ role: ctx.role, platformAdmin: ctx.platformAdmin }}
            manage={manage}
            filter={filter}
            first={first}
          />
          {manage ? null : <Ikincil>{t('team.adminOnly')}</Ikincil>}
        </PanelSayfa>
      </main>
    );
  });
}
