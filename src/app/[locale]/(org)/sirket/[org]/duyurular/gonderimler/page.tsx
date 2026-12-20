import type { OrgRouteParams } from '@/features/org/server/context';
import { redirect } from '@/i18n/navigation';
import { initLocale } from '@/i18n/server';
import { orgPanelPaths } from '@/lib/routes';

/**
 * Eski Gönderimler listesi (`listDispatches`; WEB-052). koro-design v1.2'de (WEB-166) bu sayfa kalktı: her bildirim tek
 * hedefli duyuruya bağlı ve durumu Gönderiler tablosundaki satırında. Eski adres (yer imi, ana sayfa ve Sonuçlar
 * kartlarının bağlantısı, imleçli sayfa) Gönderiler'e döner; imleç taşınmaz (başka listenin imleci). Org kimliğini ve
 * erişimi Gönderiler sayfası denetler. Gönderim ayrıntısı (`[dagitim]`: iptal, başarısızlık nedeni, sayılar) şimdilik
 * yerinde kalır; gönderi sayfası ve tablo satırı oraya bağlanır.
 */
export default async function Page({ params }: OrgRouteParams) {
  const locale = await initLocale(params);
  const { org } = await params;
  redirect({ href: orgPanelPaths('company', org).posts, locale });
}
