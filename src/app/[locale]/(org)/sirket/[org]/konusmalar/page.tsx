import { getTranslations } from 'next-intl/server';

import { companyTitle } from '@/features/company/metadata';
import type { ConversationSurface } from '@/features/conversations/api';
import { ConversationList } from '@/features/conversations/components/conversation-list';
import { CONVERSATION_PAGE_SIZE } from '@/features/conversations/model';
import { openUnreadTotal } from '@/features/conversations/server/read';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { Link } from '@/i18n/navigation';
import {
  getListOrgConversationsUrl,
  type listOrgConversationsResponse,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import { ListOrgConversationsStatus } from '@/lib/api/generated/model';

export const generateMetadata = companyTitle('conversations');

const STATUSES = Object.values(ListOrgConversationsStatus);

/**
 * Şirketin konuşmaları (WEB-047, BE-162; `listOrgConversations`, işe alım + yönetici): öğrencilerin kabul ettiği
 * iletişim taleplerinden doğar. Önbelleksiz; mesaj metni kişisel veridir.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const status = enumParam(await searchParams, STATUS_PARAM, STATUSES);
    const filter = status ? { status } : {};
    const surface: ConversationSurface = { kind: 'org', orgId: ctx.orgId };
    const [t, first, unread] = await Promise.all([
      getTranslations('conversations'),
      fetchMine<listOrgConversationsResponse>(
        getListOrgConversationsUrl(ctx.orgId, { ...filter, limit: CONVERSATION_PAGE_SIZE }),
      ),
      openUnreadTotal(surface),
    ]);
    return (
      <main id="main">
        <h1>{t('list.title')}</h1>
        <p>
          {t('list.introCompany')}{' '}
          <Link href={ctx.paths.company.contactRequests}>{t('list.contactRequestsLink')}</Link>
        </p>
        {unread > 0 ? (
          <p className="font-medium">{t('list.unreadTotal', { count: unread })}</p>
        ) : null}
        <FilterNav
          label={t('list.statusFilter')}
          path={ctx.paths.company.conversations}
          name={STATUS_PARAM}
          current={status}
          options={[
            { label: t('list.allStatuses') },
            ...STATUSES.map((value) => ({ value, label: t(`statuses.${value}`) })),
          ]}
        />
        <ConversationList surface={surface} filter={filter} first={first} />
      </main>
    );
  });
}
