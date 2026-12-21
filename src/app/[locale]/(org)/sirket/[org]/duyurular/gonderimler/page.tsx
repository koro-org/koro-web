import type { OrgRouteParams } from '@/features/org/server/context';
import { redirect } from '@/i18n/navigation';
import { initLocale } from '@/i18n/server';
import { orgPanelPaths } from '@/lib/routes';

/**
 * Eski Gönderimler listesi (`listDispatches`). koro-design v1.2'de bu sayfa kalktı (şirket WEB-166, kulüp WEB-196): her
 * bildirim tek hedefli duyuruya bağlı ve durumu Duyurular tablosundaki satırında. Eski adres (yer imi, imleçli sayfa)
 * Duyurular'a döner; imleç taşınmaz (başka listenin imleci). Org kimliğini ve erişimi Duyurular sayfası denetler.
 * Gönderim ayrıntısının eski adresi (`gonderimler/<id>`) listenin çekmecesine 308 ile gider (`MOVED_PATHS`).
 */
export default async function Page({ params }: OrgRouteParams) {
  const locale = await initLocale(params);
  const { org } = await params;
  redirect({ href: orgPanelPaths('company', org).posts, locale });
}
