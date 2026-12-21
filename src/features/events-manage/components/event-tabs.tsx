'use client';

import { currentHref } from '@/components/path-nav';
import { LinkTabs } from '@/components/ui/link-tabs';
import { usePathname } from '@/i18n/navigation';

/** Etkinlik yönetiminin sekmeleri: panelin bölüm şeridiyle aynı görünüm; alt sayfada (kayıt ayrıntısı) sekmesi seçili. */
export function EventTabs({
  label,
  items,
}: {
  label: string;
  items: readonly { href: string; label: string }[];
}) {
  const current = currentHref(
    usePathname(),
    items.map((item) => item.href),
  );
  return (
    <LinkTabs
      section
      className="mb-0"
      label={label}
      value={current ?? ''}
      items={items.map((item) => ({ value: item.href, ...item }))}
    />
  );
}
