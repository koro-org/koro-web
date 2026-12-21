'use client';

import { PanelBulunamadi } from '@/components/koro/panel/panel-durum';
import { ADMIN_PATH } from '@/lib/routes';

/** Yönetim panelinde olmayan kayıt ya da sayfa (Go 404): menü yerinde kalır (WEB-193). */
export default function NotFound() {
  return <PanelBulunamadi homeHref={ADMIN_PATH} />;
}
