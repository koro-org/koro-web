import { getTranslations } from 'next-intl/server';

import { EmptyState } from '@/components/ui/empty-state';
import { MessagesTabs } from '@/features/conversations/components/messages-tabs';
import { PAGE_SIZE, readMineList } from '@/features/me/list';
import { appTitle } from '@/features/me/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { ContactRequestList } from '@/features/messages/components/contact-request-list';
import { Pager } from '@/features/public/components/pager';
import type { ListPageProps } from '@/features/public/list-page';
import {
  getListMyContactRequestsUrl,
  type listMyContactRequestsResponse,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import { MESSAGES_PATH } from '@/lib/routes';

export const generateMetadata = appTitle('messages');

/**
 * Mesajlar: şirketlerden gelen iletişim talepleri. Kabul edilen talep bir konuşma açar (BE-162, Q-40); konuşmalar
 * ikinci sekmede (`MessagesTabs`, WEB-047).
 */
export default async function Page(props: ListPageProps) {
  const { cursor } = await readMineList(props);
  const [t, page] = await Promise.all([
    getTranslations('messages'),
    fetchMine<listMyContactRequestsResponse>(
      getListMyContactRequestsUrl({ limit: PAGE_SIZE, cursor }),
    ),
  ]);
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <MessagesTabs />
      <p className="text-muted-foreground">{t('intro')}</p>
      {page.items.length > 0 ? (
        <ContactRequestList items={page.items} />
      ) : (
        <EmptyState title={t('empty')} />
      )}
      <Pager path={MESSAGES_PATH} nextCursor={page.next_cursor} />
    </main>
  );
}
