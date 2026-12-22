'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { EmptyState } from '@/components/ui/empty-state';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { queryOrgAuditEvents } from '@/lib/api/generated/endpoints/audit/audit';
import type { AuditEventDTO, AuditEventList } from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';

import { type AuditQuery, orgAuditSearch } from '../filters';
import { ActionName } from './action-name';
import { ResourceName } from './resource-name';

/**
 * Org'un denetim kaydı (WEB-014; kulüp paneliyle ortak, WEB-011; `queryOrgAuditEvents` POST gövdesi, BE-128; 03 §5.21
 * `audit.event.list_org`). Satır:
 * zaman, işlem (`ActionName`: okunur ad + Go'nun eylem kodu, WEB-212), sonuç, yapan (Go'nun verdiği görünen ad; sistem işi için
 * "sistem"), ilgili kaydın türü (`ResourceName`, WEB-215) ve gerekçe. KVKK veri en azaltma: Go döndürse de IP, tarayıcı bilgisi ve ayrıntı (metadata)
 * gösterilmez. Kişisel veri: sunucuda önbelleksiz, devamı istemcide ham istekle, süzgeç aynı kalır. Bileşen org
 * türünden bağımsızdır (kulüp/şirket panelleri de kullanabilir). Satır anahtarı Go'nun kalıcı kayıt kimliği
 * (`event_id`, BE-127): sayfalar birleşirken satır karışmaz, satır `#denetim-<event_id>` ile doğrudan açılır.
 */
const auditAnchor = (eventId: string) => `denetim-${eventId}`;

export function AuditLog({
  orgId,
  query,
  first,
}: {
  orgId: string;
  query: AuditQuery;
  first: AuditEventList;
}) {
  const t = useTranslations('audit');
  const format = useFormatter();
  const pages = useCursorPages<AuditEventDTO>(first, (cursor) =>
    queryOrgAuditEvents(orgId, orgAuditSearch(query, ORG_PAGE_SIZE, cursor)),
  );
  if (pages.items.length === 0) return <EmptyState title={t('empty')} />;
  return (
    <>
      <ol className="mb-4 list-none divide-y rounded-lg border bg-card p-0 text-sm [&>li]:px-4 [&>li]:py-3">
        {pages.items.map((e) => (
          <li key={e.event_id} id={auditAnchor(e.event_id)}>
            <p>
              <time dateTime={e.occurred_at}>
                {format.dateTime(new Date(e.occurred_at), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </time>
              {' · '}
              <ActionName action={e.action} />
              {' · '}
              {t(`outcomes.${e.outcome}`)}
            </p>
            <p>
              {t('actor')} {e.actor.display ?? (e.actor.user_id ? t('unknownActor') : t('system'))}
              {e.resource_type ? (
                <>
                  {' · '}
                  {t('resource')} <ResourceName type={e.resource_type} />
                </>
              ) : null}
            </p>
            {e.reason ? (
              <p>
                {t('reason')} <q>{e.reason}</q>
              </p>
            ) : null}
          </li>
        ))}
      </ol>
      <LoadMore pages={pages} />
    </>
  );
}
