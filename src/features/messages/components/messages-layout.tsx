'use client';

import type { ReactNode } from 'react';

import { SayfaBasligi } from '@/features/me/components/site-page';
import { usePathname } from '@/i18n/navigation';
import { MESSAGES_PATH } from '@/lib/routes';
import { cn } from '@/lib/utils';

/**
 * Mesajlar düzeni (koro-design B20 `koro-mesajlar__duzen`, WEB-111): 1024 px ve üstünde solda gelen kutusu, sağda
 * açık talep ya da konuşma; daha dar ekranda liste ve konuşma ayrı ekrandır (`/mesajlar` yalnız kutu, ayrıntı yalnız
 * konuşma, "Mesajlar" geri bağlantısıyla). Sayfa başlığı (h1) yalnız kutu sayfasında; ayrıntıda h1 şirketin adıdır.
 */
export function MessagesLayout({
  title,
  inbox,
  children,
}: {
  title: string;
  inbox: ReactNode;
  children: ReactNode;
}) {
  const index = usePathname() === MESSAGES_PATH;
  return (
    <>
      {index ? <SayfaBasligi>{title}</SayfaBasligi> : null}
      <div
        className={cn(
          'grid min-w-0 gap-10 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]',
          !index && 'lg:pt-2',
        )}
      >
        <div className={cn('min-w-0', !index && 'hidden lg:block')}>{inbox}</div>
        <div className={cn('min-w-0', index && 'hidden lg:block')}>{children}</div>
      </div>
    </>
  );
}
