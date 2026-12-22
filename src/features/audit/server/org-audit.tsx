import 'server-only';

import { getTranslations } from 'next-intl/server';

import { Ikincil, PanelBaslik, PanelSayfa, YalinKart } from '@/components/koro/panel/panel-p2';
import { buttonVariants } from '@/components/ui/button';
import { fieldClasses } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { fetchMine } from '@/features/me/server/fetch';
import { ORG_PAGE_SIZE, type SearchParams } from '@/features/org/list';
import type { OrgContext } from '@/features/org/server/context';
import { PageMessages } from '@/i18n/panel-messages';
import {
  getQueryOrgAuditEventsUrl,
  type queryOrgAuditEventsResponse,
} from '@/lib/api/generated/endpoints/audit/audit';

import type { ReactNode } from 'react';

import {
  ACTION_PARAM,
  AUDIT_MAX_DAYS,
  auditFilter,
  FROM_PARAM,
  orgAuditSearch,
  TO_PARAM,
  todayIn,
} from '../filters';
import { ActionName } from '../components/action-name';
import { AuditLog } from '../components/audit-log';

/**
 * Org'un denetim kaydı sayfası (WEB-014'ün üniversite sayfasından ortaklaştırıldı; kulüp ve üniversite panelleri,
 * WEB-011). Süzgeç tarih aralığı ve eylem adıdır (kişisel veri değil; URL'de, sayfa yeniden okunur); formun
 * `action`'ı yok: aynı sayfaya GET. Go'nun aralık hatası (`audit.invalid_range`) sayfayı düşürmez, varsayılan aralığa
 * döner. Bileşen değil işlevdir: okumalar sayfanın `guardOrgPage`'i içinde beklenir (403 → `OrgForbidden`).
 */
export async function renderOrgAudit(ctx: OrgContext, search: SearchParams): Promise<ReactNode> {
  const today = todayIn(new Date());
  let filter = auditFilter(search, today);
  const read = (f: typeof filter) =>
    fetchMine<queryOrgAuditEventsResponse>(getQueryOrgAuditEventsUrl(ctx.orgId), {
      search: orgAuditSearch(f, ORG_PAGE_SIZE),
      missing: ['audit.invalid_range'],
    });
  const t = await getTranslations('audit');
  let first = await read(filter);
  if (!first) {
    filter = { ...auditFilter({}, today), invalid: true };
    first = await read(filter);
  }
  return (
    <main id="main">
      <PanelSayfa genis>
        <PanelBaslik>{t('title')}</PanelBaslik>
        <YalinKart className="gap-4">
          <Ikincil>{t('intro', { days: AUDIT_MAX_DAYS })}</Ikincil>
          <form
            method="get"
            aria-label={t('filterLabel')}
            className="m-0 grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_2fr_auto]"
          >
            <p className="m-0 flex min-w-0 flex-col gap-1.5">
              <label className={fieldClasses.label} htmlFor="audit-from">
                {t('from')}
              </label>
              <input
                className={fieldClasses.control}
                id="audit-from"
                type="date"
                name={FROM_PARAM}
                defaultValue={filter.from}
              />
            </p>
            <p className="m-0 flex min-w-0 flex-col gap-1.5">
              <label className={fieldClasses.label} htmlFor="audit-to">
                {t('to')}
              </label>
              <input
                className={fieldClasses.control}
                id="audit-to"
                type="date"
                name={TO_PARAM}
                defaultValue={filter.to}
                max={today}
              />
            </p>
            <p className="m-0 flex min-w-0 flex-col gap-1.5">
              <label className={fieldClasses.label} htmlFor="audit-action">
                {t('action')}
              </label>
              <input
                className={fieldClasses.control}
                id="audit-action"
                type="text"
                name={ACTION_PARAM}
                defaultValue={filter.action ?? ''}
                aria-describedby="audit-action-hint"
                spellCheck={false}
                autoComplete="off"
              />
            </p>
            <button type="submit" className={buttonVariants()}>
              {t('apply')}
            </button>
          </form>
          <Ikincil id="audit-action-hint">{t('actionHint')}</Ikincil>
        </YalinKart>
        {filter.invalid ? (
          <Notice role="alert" variant="destructive" className="mb-4">
            {t('invalidRange')}
          </Notice>
        ) : null}
        <Ikincil>
          {t('range', { from: filter.from, to: filter.to })}
          {filter.action ? (
            <>
              {' · '}
              {t('action')}: <ActionName action={filter.action} />
            </>
          ) : null}
        </Ikincil>
        {first ? (
          <PageMessages namespaces={['audit.actions', 'audit.resources']}>
            <AuditLog
              key={`${filter.from}|${filter.to}|${filter.action ?? ''}`}
              orgId={ctx.orgId}
              query={{ from: filter.from, to: filter.to, action: filter.action }}
              first={first}
            />
          </PageMessages>
        ) : null}
      </PanelSayfa>
    </main>
  );
}
