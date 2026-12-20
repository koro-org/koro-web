import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import { PanelBaslik } from '@/components/koro/panel/panel-p2';
import { buttonVariants } from '@/components/ui/button';
import { LinkTabs } from '@/components/ui/link-tabs';
import { fetchMine } from '@/features/me/server/fetch';
import type { OrgContext } from '@/features/org/server/context';
import { STATUS_PARAM } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import {
  getListOrgConversationsUrl,
  type listOrgConversationsResponse,
} from '@/lib/api/generated/endpoints/messaging/messaging';

import type { ConversationSurface } from '../api';
import { CONVERSATION_PAGE_SIZE } from '../model';
import { ConversationList } from './conversation-list';

export type CompanyConversationStatus = 'open' | 'closed';

/**
 * Şirket Mesajlar ekranının bölünmüş görünümü (koro-design panel `mesajlar.html` `p4-bolunmus`; WEB-114): solda
 * "Açık | Kapalı" sekmeleri + konuşma listesi (`ConversationList`, seçili konuşma vurgulu), sağda konuşma (`main`
 * içerik). Hiç konuşma yoksa "Henüz konuşman yok." + "Talepleri gör". Okumalar önbelleksiz (`fetchMine`); çağıran
 * `guardCompanyStudentPage` içinde bekler.
 */
export async function loadCompanyMessages(
  ctx: Pick<OrgContext, 'orgId' | 'paths'>,
  status: CompanyConversationStatus,
  content: ReactNode,
  activeId?: string,
): Promise<ReactNode> {
  const surface: ConversationSurface = { kind: 'org', orgId: ctx.orgId };
  const read = (s: CompanyConversationStatus) =>
    fetchMine<listOrgConversationsResponse>(
      getListOrgConversationsUrl(ctx.orgId, { status: s, limit: CONVERSATION_PAGE_SIZE }),
    );
  const [t, first] = await Promise.all([getTranslations('conversations'), read(status)]);
  const other =
    first.items.length === 0 && !activeId
      ? await read(status === 'open' ? 'closed' : 'open')
      : null;
  const path = ctx.paths.company.conversations;
  if (other && other.items.length === 0) {
    return (
      <>
        <PanelBaslik>{t('list.titleCompany')}</PanelBaslik>
        <BosDurum
          kind="start"
          title={t('list.emptyCompany')}
          description={t('list.emptyCompanyBody')}
          action={
            <Link
              href={ctx.paths.company.contactRequests}
              className={buttonVariants({ size: 'sm' })}
            >
              {t('list.contactRequestsLink')}
            </Link>
          }
        />
      </>
    );
  }
  return (
    <>
      <PanelBaslik>{t('list.titleCompany')}</PanelBaslik>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <nav aria-label={t('list.navLabel')} className="flex min-w-0 flex-col gap-3">
          <LinkTabs
            label={t('list.statusFilter')}
            value={status}
            className="mb-0"
            items={(['open', 'closed'] as const).map((value) => ({
              value,
              href: value === 'open' ? path : `${path}?${STATUS_PARAM}=${value}`,
              label: t(`list.tabs.${value}`),
            }))}
          />
          <ConversationList
            surface={surface}
            filter={{ status }}
            first={first}
            {...(activeId ? { activeId } : {})}
            empty={
              other ? (
                <div className="flex flex-col items-start gap-3">
                  <p className="m-0 panel-govde">{t(`list.noConversations.${status}`)}</p>
                  <Link
                    href={status === 'closed' ? path : `${path}?${STATUS_PARAM}=closed`}
                    className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                  >
                    {status === 'closed' ? t('list.returnToOpen') : t('list.seeClosed')}
                  </Link>
                </div>
              ) : null
            }
          />
        </nav>
        {other ? null : <div className="min-w-0">{content}</div>}
      </div>
    </>
  );
}
