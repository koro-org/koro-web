import { getTranslations } from 'next-intl/server';
import { type ReactNode, Suspense } from 'react';

import { IskeletListesi } from '@/components/koro/iskelet';
import { ArriveWhole } from '@/components/shell/arrive-whole';
import { Inbox } from '@/features/messages/components/inbox';
import { MessagesLayout } from '@/features/messages/components/messages-layout';
import { initLocale, type LocaleParams } from '@/i18n/server';

/**
 * Mesajlar (koro-design B20, WEB-111): tek mesaj kutusu (bekleyen talepler + konuşmalar) ve açık talep/konuşma.
 * Kutu kendi `<Suspense>` deliğinde (iskeletle) okunur; ayrıntı sayfası değişse de düzen kalır, eylem sonrası
 * `router.refresh()` kutuyu da yeniler.
 */
export default async function Layout({ children, params }: LocaleParams & { children: ReactNode }) {
  await initLocale(params);
  const t = await getTranslations('messages');
  return (
    <main id="main">
      <MessagesLayout
        title={t('title')}
        inbox={
          <Suspense
            fallback={
              <IskeletListesi
                count={4}
                liveLabel={t('inbox.loading')}
                label={`${t('inbox.loading')}…`}
              />
            }
          >
            <ArriveWhole>
              <Inbox />
            </ArriveWhole>
          </Suspense>
        }
      >
        {children}
      </MessagesLayout>
    </main>
  );
}
