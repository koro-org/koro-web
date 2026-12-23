'use client';

/**
 * Kabuğun (düzenlerin) sunucu bileşenlerinde kullanılan ortak istemci parçaları (WEB-227). Düzen bunları doğrudan
 * değil buradan alır; sayfalar bu dosyayı kullanmaz.
 *
 * Neden: Next, sunucu bileşeninden çağrılan her istemci modülünü sayfa başına tek betik listesine bağlar. Aynı modülü
 * hem düzen hem sayfa çağırırsa liste sayfanınkidir: üst çubuktaki bağlantı sayfanın kendi betiğini bekler, o inmezse
 * hesap menüsü ve çıkış da çalışmaz. Yalnız düzenin çağırdığı bu dosya düzenin betiğiyle gelir. Kural
 * `i18n/client-messages.test.ts`'te, davranış `e2e/gate-forms.spec.ts`'te.
 */
export { KoroIsaret, KoroYatayLogo } from '@/components/koro/koro-isaret';
export { Link } from '@/i18n/navigation';
export { BellIcon, ExternalLinkIcon, SearchIcon } from 'lucide-react';
