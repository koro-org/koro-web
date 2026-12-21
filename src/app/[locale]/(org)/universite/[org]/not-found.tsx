'use client';

import { useParams } from 'next/navigation';

import { PanelBulunamadi } from '@/components/koro/panel/panel-durum';
import { orgPanelPaths } from '@/lib/routes';

/** Panelde olmayan kayıt ya da sayfa (Go 404): menü yerinde kalır (WEB-193). */
export default function NotFound() {
  const { org } = useParams<{ org: string }>();
  return <PanelBulunamadi homeHref={orgPanelPaths('university', org).home} />;
}
