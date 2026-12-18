'use client';

import { useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { adminListDestructionLogs } from '@/lib/api/generated/endpoints/kvkk/kvkk';
import type {
  AdminListDestructionLogsParams,
  DestructionLogDTO,
  LogListOutputBody,
} from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';

import { DateTime } from '../../../components/date-time';
import { ADMIN_PAGE_SIZE } from '../../../list';

/**
 * İmha kaydı (`adminListDestructionLogs`; 02 §16.3, yalnız ekleme; DPO + pad okur). Politika ve gece koşusu başına,
 * hesap silmede modül başına bir satır; en yenisi önce. Ayrıntıda yalnız sayılar ve hatalar (kişi verisi yok);
 * deneme koşusunda silinen sayısı 0'dır (`dry_run`). Devam sayfaları istemcide (imleç adreste değil).
 */
export function DestructionLogs({
  params,
  first,
}: {
  params: AdminListDestructionLogsParams;
  first: LogListOutputBody;
}) {
  const t = useTranslations('admin.privacy.destruction');
  const pages = useCursorPages<DestructionLogDTO>(first, (cursor) =>
    adminListDestructionLogs({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
  );
  return (
    <section aria-labelledby="admin-destruction-title">
      <h2 id="admin-destruction-title">{t('listTitle')}</h2>
      {pages.items.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {pages.items.map((log) => (
          <CardListItem key={log.destruction_log_id}>
            <LogRow log={log} />
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </section>
  );
}

function LogRow({ log }: { log: DestructionLogDTO }) {
  const t = useTranslations('admin.privacy.destruction');
  const tMethods = useTranslations('admin.privacy.retention.methods');
  const dryRun = log.details.dry_run === true;
  const details = Object.entries(log.details).filter(([key]) => key !== 'dry_run');
  return (
    <article aria-labelledby={`destruction-${log.destruction_log_id}`}>
      <h3 id={`destruction-${log.destruction_log_id}`}>
        <code>{log.policy_code}</code> · <DateTime iso={log.created_at} />
      </h3>
      <DescriptionList>
        <dt>{t('result')}</dt>
        <dd>
          {dryRun
            ? t('dryRun', { count: log.record_count })
            : t('destroyed', { count: log.record_count })}
        </dd>
        <dt>{t('target')}</dt>
        <dd>
          <code>{log.target}</code> ({log.module}) · {tMethods(log.method)}
        </dd>
        <dt>{t('cutoff')}</dt>
        <dd>
          <DateTime iso={log.period_cutoff} />
        </dd>
        <dt>{t('run')}</dt>
        <dd>
          <DateTime iso={log.started_at} /> – <DateTime iso={log.finished_at} /> ·{' '}
          <code>{log.run_id}</code>
        </dd>
        {details.length > 0 ? (
          <>
            <dt>{t('details')}</dt>
            <dd>
              <CardList>
                {details.map(([key, value]) => (
                  <CardListItem key={key}>
                    <p>
                      <code>{key}</code>:{' '}
                      {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                    </p>
                  </CardListItem>
                ))}
              </CardList>
            </dd>
          </>
        ) : null}
      </DescriptionList>
    </article>
  );
}
