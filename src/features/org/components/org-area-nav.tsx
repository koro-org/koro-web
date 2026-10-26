import { getTranslations } from 'next-intl/server';

import { Link } from '@/i18n/navigation';
import { DASHBOARD_PATH } from '@/lib/routes';

/** Org panellerinin alan gezinmesi: kişisel alana dönüş (panelin kendi gezinmesi `OrgShell`'de). */
export async function OrgAreaNav() {
  const t = await getTranslations('org.area');
  return (
    <nav aria-label={t('label')}>
      <ul>
        <li>
          <Link href={DASHBOARD_PATH}>{t('dashboard')}</Link>
        </li>
      </ul>
    </nav>
  );
}
