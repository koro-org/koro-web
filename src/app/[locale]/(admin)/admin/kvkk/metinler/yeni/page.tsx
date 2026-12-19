import { getTranslations } from 'next-intl/server';

import { AdminFormCard, AdminPage } from '@/features/admin/components/admin-page';
import { adminTitle } from '@/features/admin/metadata';
import { NoticeCreateForm } from '@/features/admin/privacy/notices/components/notice-create-form';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { todayIn } from '@/features/audit/filters';
import { fetchMine } from '@/features/me/server/fetch';
import {
  type adminListConsentPurposesResponse,
  getAdminListConsentPurposesUrl,
} from '@/lib/api/generated/endpoints/consent/consent';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('newNotice');

/**
 * Yeni metin taslağı (WEB-018; `adminCreateNotice`, DPO). Rıza metninin amaç seçenekleri açık rızaya dayanan amaçlardır
 * (`adminListConsentPurposes`; Go diğerini 422 `consent.not_consent_based` ile reddeder). Varsayılan sürüm numarası
 * bugünün Türkiye günü (`YYYY.MM.DD`; aynı gün ikinci sürüm `-2`).
 */
export default async function Page({ params }: AdminRouteParams) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const [t, purposes] = await Promise.all([
      getTranslations('admin.privacy.notices'),
      fetchMine<adminListConsentPurposesResponse>(getAdminListConsentPurposesUrl()),
    ]);
    const choices = purposes.items
      .filter((p) => p.legal_basis === 'explicit_consent')
      .map((p) => ({
        value: p.purpose_code,
        label: p.active ? p.purpose_code : t('inactivePurpose', { code: p.purpose_code }),
      }));
    return (
      <AdminPage
        title={t('createTitle')}
        intro={t('createIntro')}
        back={{ href: ADMIN_PATHS.notices, label: t('back') }}
      >
        <AdminFormCard>
          <NoticeCreateForm
            purposes={choices}
            defaultVersion={todayIn(new Date()).replaceAll('-', '.')}
            reauth={ctx.reauth}
          />
        </AdminFormCard>
      </AdminPage>
    );
  });
}
