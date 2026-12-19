import { getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import { CreateRuleForm, LintRuleList } from '@/features/admin/catalog/components/form-lint-rules';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import {
  type adminListFormLintRulesResponse,
  getAdminListFormLintRulesUrl,
} from '@/lib/api/generated/endpoints/events/events';

export const generateMetadata = adminTitle('formLintRules');

/** Kayıt formu KVKK kuralları (WEB-015; `adminListFormLintRules`: etkin ve emekli, engelleyenler önce). */
export default async function Page({ params }: AdminRouteParams) {
  await openAdminPage(params);
  return guardAdminPage(async () => {
    const [t, list] = await Promise.all([
      getTranslations('admin.lintRules'),
      fetchMine<adminListFormLintRulesResponse>(getAdminListFormLintRulesUrl()),
    ]);
    return (
      <AdminPage title={t('title')} intro={t('intro')}>
        <LintRuleList rules={list.items} />
        <CreateRuleForm />
      </AdminPage>
    );
  });
}
