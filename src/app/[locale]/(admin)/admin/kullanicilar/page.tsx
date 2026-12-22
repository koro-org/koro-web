import { getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminAction } from '@/features/admin/server/guard';
import { UserSearch } from '@/features/admin/users/components/user-search';

export const generateMetadata = adminTitle('users');

/**
 * Kullanıcılar (WEB-015; `adminQueryUsers`, POST gövdesi). Sunucuda okuma yok: arama ölçütleri kişisel veridir ve her arama Go'da
 * denetlenir; arama yalnız düğmeyle, sonuçlar bileşen belleğinde (`UserSearch`). Kayıt türü süzgeci herkese, platform
 * rolü süzgeci yalnız platform yöneticisi ipucuyla (WEB-085).
 */
export default async function Page({ params }: AdminRouteParams) {
  const ctx = await openAdminPage(params);
  return guardAdminAction('userSearch', async () => {
    const t = await getTranslations('admin.users');
    return (
      <AdminPage title={t('title')}>
        {/* Platform rolü süzgeci yalnız platform yöneticisi ipucuyla (BE-190; yetki Go'da). */}
        <UserSearch showPlatformRole={ctx.roles.includes('platform_admin')} />
      </AdminPage>
    );
  });
}
