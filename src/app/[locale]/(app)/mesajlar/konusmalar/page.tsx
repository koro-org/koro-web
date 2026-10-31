import { getTranslations } from 'next-intl/server';

import { ME_SURFACE } from '@/features/conversations/api';
import { ConversationList } from '@/features/conversations/components/conversation-list';
import { MessagesTabs } from '@/features/conversations/components/messages-tabs';
import { CONVERSATION_PAGE_SIZE } from '@/features/conversations/model';
import { appTitle } from '@/features/me/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, STATUS_PARAM } from '@/features/org/list';
import type { ListPageProps } from '@/features/public/list-page';
import { initLocale } from '@/i18n/server';
import {
  getListMyConversationsUrl,
  type listMyConversationsResponse,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import { ListMyConversationsStatus } from '@/lib/api/generated/model';
import { CONVERSATIONS_PATH } from '@/lib/routes';

export const generateMetadata = appTitle('conversations');

const STATUSES = Object.values(ListMyConversationsStatus);

/** Konuşmalarım (WEB-047, BE-162; `listMyConversations`): kabul ettiğim iletişim taleplerinden doğan konuşmalar. */
export default async function Page({ params, searchParams }: ListPageProps) {
  await initLocale(params);
  const status = enumParam(await searchParams, STATUS_PARAM, STATUSES);
  const filter = status ? { status } : {};
  const [t, first] = await Promise.all([
    getTranslations('conversations'),
    fetchMine<listMyConversationsResponse>(
      getListMyConversationsUrl({ ...filter, limit: CONVERSATION_PAGE_SIZE }),
    ),
  ]);
  return (
    <main id="main">
      <h1>{t('list.title')}</h1>
      <MessagesTabs />
      <p className="text-muted-foreground">{t('list.introStudent')}</p>
      <FilterNav
        label={t('list.statusFilter')}
        path={CONVERSATIONS_PATH}
        name={STATUS_PARAM}
        current={status}
        options={[
          { label: t('list.allStatuses') },
          ...STATUSES.map((value) => ({ value, label: t(`statuses.${value}`) })),
        ]}
      />
      <ConversationList surface={ME_SURFACE} filter={filter} first={first} />
    </main>
  );
}
