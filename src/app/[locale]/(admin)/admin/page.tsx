import { getTranslations } from 'next-intl/server';

import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { adminTitle } from '@/features/admin/metadata';
import { adminNavGroups } from '@/features/admin/nav';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { Link } from '@/i18n/navigation';

export const generateMetadata = adminTitle('home');

/**
 * Yönetim paneli genel bakışı (WEB-015): rolüne açık bölümler (ipucu) ve kısa açıklamaları. Veri okuması yok; her
 * bölüm kendi sayfasında Go'dan okur. Düzen (WEB-048b): başlığın altına istatistik kutucukları (`StatGrid`/`Stat`;
 * BE-163/164 web işi) eklenecek; bölümler kart ızgarası.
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
      <p className="text-muted-foreground">{t('intro')}</p>
      {/* İstatistik kutucukları (BE-163/164) buraya: <StatGrid><Stat … /></StatGrid>. */}
      {groups.length === 0 ? <EmptyState title={t('noSections')} /> : null}
      {groups.map((group) => (
        <section key={group.key} aria-labelledby={`admin-group-${group.key}`} className="mb-6">
          <h2 id={`admin-group-${group.key}`}>{tNav(`groups.${group.key}`)}</h2>
          <CardList columns={3}>
            {group.items.map((item) => (
              <CardListItem key={item.key} className="relative hover:bg-accent">
                {/* Kartın tamamı tıklanır (bağlantının ::after katmanı); metin yine bağlantının adı + açıklama. */}
                <Link
                  href={item.href}
                  className="font-semibold text-primary after:absolute after:inset-0 after:rounded-lg"
                >
                  {tNav(`items.${item.key}`)}
                </Link>
                <p className="text-sm text-muted-foreground">{tNav(`descriptions.${item.key}`)}</p>
              </CardListItem>
            ))}
          </CardList>
        </section>
      ))}
    </main>
  );
}
