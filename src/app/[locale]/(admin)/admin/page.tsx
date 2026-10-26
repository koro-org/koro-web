import { getTranslations } from 'next-intl/server';

import { adminTitle } from '@/features/admin/metadata';
import { adminNavGroups } from '@/features/admin/nav';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { Link } from '@/i18n/navigation';

export const generateMetadata = adminTitle('home');

/**
 * Yönetim paneli genel bakışı (WEB-015): rolüne açık bölümler (ipucu) ve kısa açıklamaları. Veri okuması yok; her
 * bölüm kendi sayfasında Go'dan okur.
 */
export default async function Page({ params }: AdminRouteParams) {
  const ctx = await openAdminPage(params);
  const [t, tNav] = await Promise.all([
    getTranslations('admin.home'),
    getTranslations('admin.nav'),
  ]);
  const groups = adminNavGroups(ctx.roles);
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <p>{t('intro')}</p>
      {groups.length === 0 ? <p>{t('noSections')}</p> : null}
      {groups.map((group) => (
        <section key={group.key} aria-labelledby={`admin-group-${group.key}`}>
          <h2 id={`admin-group-${group.key}`}>{tNav(`groups.${group.key}`)}</h2>
          <ul>
            {group.items.map((item) => (
              <li key={item.key}>
                <Link href={item.href}>{tNav(`items.${item.key}`)}</Link>
                {' – '}
                {tNav(`descriptions.${item.key}`)}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
