import { getTranslations } from 'next-intl/server';

import { PathNav } from '@/components/path-nav';
import { DASHBOARD_PATH } from '@/lib/routes';

/** Kurum panelinin dışındaki `(org)` sayfalarının (seçiciler, şirket kaydı) alan gezinmesi: kişisel alana dönüş. */
export async function OrgAreaNav() {
  const t = await getTranslations('org.area');
  return (
    <PathNav
      label={t('label')}
      items={[{ href: DASHBOARD_PATH, label: t('dashboard') }]}
      variant="header"
    />
  );
}
