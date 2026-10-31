'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { EmptyState } from '@/components/ui/empty-state';
import { Link } from '@/i18n/navigation';
import { adminListModerationActions } from '@/lib/api/generated/endpoints/feed/feed';
import type {
  AdminListModerationActionsParams,
  ModerationActionDTO,
  ModerationActionList,
} from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { ADMIN_PATHS } from '@/lib/routes';

import { ActorRef } from '../../components/actor-ref';
import { useEnumLabel } from '../../components/use-enum-label';
import { ADMIN_PAGE_SIZE } from '../../list';

/**
 * Moderasyon kararları geçmişi (`adminListModerationActions`, yeni önce; yalnız ekleme: kararlar silinmez). Satır:
 * zaman, eylem, gerekçe kodu, karar veren, hedef (org → yönetim sayfası), bağlı şikâyet, moderatör notu. İlk sayfa
 * sunucuda önbelleksiz, devamı istemcide aynı süzgeçle.
 */
export function ModerationHistory({
  params,
  first,
  me,
}: {
  params: AdminListModerationActionsParams;
  first: ModerationActionList;
  me: string;
}) {
  const t = useTranslations('admin.moderation.history');
  const label = useEnumLabel();
  const format = useFormatter();
  const pages = useCursorPages<ModerationActionDTO>(first, (cursor) =>
    adminListModerationActions({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
  );
  if (pages.items.length === 0) return <EmptyState title={t('empty')} />;
  return (
    <>
      <ol>
        {pages.items.map((m) => (
          <li key={m.moderation_action_id}>
            <p>
              <time dateTime={m.created_at}>
                {format.dateTime(new Date(m.created_at), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </time>
              {' · '}
              {label('admin.moderation.history.actions', m.action)}
              {' · '}
              {label('admin.moderation.reasonCodes', m.reason_code)}
              {' · '}
              {t('by')} <ActorRef userId={m.actor_user_id} me={me} />
            </p>
            <p>
              {m.target_type === 'org' ? (
                <Link href={ADMIN_PATHS.org(m.target_id)}>{t('targetOrg')}</Link>
              ) : (
                <>
                  {t('targetPost')} <code>{m.target_id}</code>
                </>
              )}
              {m.report_id ? (
                <>
                  {' · '}
                  <Link href={ADMIN_PATHS.report(m.report_id)}>{t('report')}</Link>
                </>
              ) : null}
            </p>
            {m.note ? (
              <p>
                {t('note')} <q>{m.note}</q>
              </p>
            ) : null}
          </li>
        ))}
      </ol>
      <LoadMore pages={pages} />
    </>
  );
}
