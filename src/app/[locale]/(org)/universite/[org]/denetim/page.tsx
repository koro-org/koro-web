import { getTranslations } from 'next-intl/server';

import { fetchMine } from '@/features/me/server/fetch';
import { ORG_PAGE_SIZE, type SearchParams } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  ACTION_PARAM,
  AUDIT_MAX_DAYS,
  auditFilter,
  FROM_PARAM,
  TO_PARAM,
  todayIn,
} from '@/features/university/audit';
import { AuditLog } from '@/features/university/components/audit-log';
import {
  getListOrgAuditEventsUrl,
  type listOrgAuditEventsResponse,
} from '@/lib/api/generated/endpoints/audit/audit';

export const generateMetadata = orgTitle('audit');

/**
 * Org'un denetim kaydı (WEB-014; `listOrgAuditEvents`, temsilci S·k-cs). Süzgeç tarih aralığı ve eylem adıdır (kişisel
 * veri değil; URL'de, sayfa yeniden okunur); formun `action`'ı yok: aynı sayfaya GET. Go'nun aralık hatası
 * (`audit.invalid_range`) sayfayı düşürmez, varsayılan aralığa döner.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'university');
  return guardOrgPage(async () => {
    const search = await searchParams;
    const today = todayIn(new Date());
    let filter = auditFilter(search, today);
    const read = (f: typeof filter) =>
      fetchMine<listOrgAuditEventsResponse>(
        getListOrgAuditEventsUrl(ctx.orgId, {
          occurred_from: f.from,
          occurred_to: f.to,
          ...(f.action ? { action: f.action } : {}),
          limit: ORG_PAGE_SIZE,
        }),
        { missing: ['audit.invalid_range'] },
      );
    const t = await getTranslations('university.audit');
    let first = await read(filter);
    if (!first) {
      filter = { ...auditFilter({}, today), invalid: true };
      first = await read(filter);
    }
    return (
      <main id="main">
        <h1>{t('title')}</h1>
        <p>{t('intro', { days: AUDIT_MAX_DAYS })}</p>
        <form aria-label={t('filterLabel')}>
          <p>
            <label htmlFor="audit-from">{t('from')}</label>{' '}
            <input id="audit-from" type="date" name={FROM_PARAM} defaultValue={filter.from} />
          </p>
          <p>
            <label htmlFor="audit-to">{t('to')}</label>{' '}
            <input id="audit-to" type="date" name={TO_PARAM} defaultValue={filter.to} max={today} />
          </p>
          <p>
            <label htmlFor="audit-action">{t('action')}</label>{' '}
            <input
              id="audit-action"
              type="text"
              name={ACTION_PARAM}
              defaultValue={filter.action ?? ''}
              aria-describedby="audit-action-hint"
              spellCheck={false}
              autoComplete="off"
            />
          </p>
          <p id="audit-action-hint">{t('actionHint')}</p>
          <button type="submit">{t('apply')}</button>
        </form>
        {filter.invalid ? <p role="alert">{t('invalidRange')}</p> : null}
        <p>{t('range', { from: filter.from, to: filter.to })}</p>
        {first ? (
          <AuditLog
            key={`${filter.from}|${filter.to}|${filter.action ?? ''}`}
            orgId={ctx.orgId}
            query={{ from: filter.from, to: filter.to, action: filter.action }}
            first={first}
          />
        ) : null}
      </main>
    );
  });
}
