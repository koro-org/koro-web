import { getTranslations } from 'next-intl/server';

import { BosDurum } from '@/components/koro/bos-durum';
import { buttonVariants } from '@/components/ui/button';
import { CLUBS_PATH } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import { FOLLOWS_PATH } from '@/lib/routes';

import type { NotificationsEmptyKind } from '../empty';

/**
 * Boş bildirim listesi (koro-design B19 `durum=bos`; WEB-178 `ogrenci-bildirim-yonu`): takibi olmayana "Kulüpleri
 * keşfet", takip ettiği her kulübün bildirimini kapatmış okura bunu söyleyip "Bildirimleri yönet" (Kulüplerim › Takip,
 * kulüp başına anahtar), bildirimi açık takibi olana "yeni haber yok" ve aynı tercihler bağlantısı.
 */
export async function NotificationsEmpty({ kind }: { kind: NotificationsEmptyKind }) {
  const t = await getTranslations('notifications');
  const discover = kind === 'discover';
  return (
    <BosDurum
      kind="start"
      title={t('empty')}
      description={t(`page.emptyBodies.${kind}`)}
      action={
        <Link
          href={discover ? CLUBS_PATH : FOLLOWS_PATH}
          className={buttonVariants({ size: 'sm' })}
        >
          {discover ? t('page.discoverClubs') : t('page.manageNotifications')}
        </Link>
      }
    />
  );
}
