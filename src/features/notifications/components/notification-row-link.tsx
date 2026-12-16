'use client';

import type { ReactNode } from 'react';

import { Link } from '@/i18n/navigation';

import { runMeAction } from '../../me/actions';

/**
 * Bildirim satırının bağlantısı (koro-design B19: "satırın tamamı `link_path`'e gider ve açılınca okundu sayılır";
 * WEB-111). Okunmamış satırda tıklayınca okundu işareti arka planda gider (sonucu beklenmez, hata yutulur: bildirim
 * listede okunmamış kalır, "Tümünü okundu say" yine çalışır). Gezinme engellenmez.
 */
export function NotificationRowLink({
  href,
  notificationId,
  unread,
  className,
  children,
}: {
  href: string;
  notificationId: string;
  unread: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={className}
      onClick={() => {
        if (unread) {
          runMeAction({ kind: 'markNotificationRead', notificationId }).catch(() => undefined);
        }
      }}
    >
      {children}
    </Link>
  );
}
