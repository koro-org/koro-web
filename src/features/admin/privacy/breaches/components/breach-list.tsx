'use client';

import { useTranslations } from 'next-intl';
import { Fragment, useState } from 'react';

import { StaleNotice } from '@/components/forms/stale-notice';
import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { useRouter } from '@/i18n/navigation';
import { adminListBreaches } from '@/lib/api/generated/endpoints/kvkk/kvkk';
import type { AdminListBreachesParams, BreachDTO } from '@/lib/api/generated/model';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { useEtagVersion } from '@/lib/forms/use-etag';

import { ActorRef } from '../../../components/actor-ref';
import { DateTime } from '../../../components/date-time';
import { ToggleSection } from '../../../components/toggle-section';
import { ADMIN_PAGE_SIZE } from '../../../list';
import { BreachClockText } from '../../components/deadline-text';
import { breachClock } from '../../deadlines';
import { BreachClose, BreachUpdateForm } from './breach-forms';

/**
 * İhlal kayıtları (`adminListBreaches`; DPO + pad; tespit anına göre yeniden eskiye, imleçli: BE-129). Her kaydın
 * Kurul bildirimi (72 saat) ve veri sorumlusu bildirimi (24 saat) göstergesi Go'nun son tarihlerinden ve kalan
 * saatlerinden (`breachClock`); sayfa yenilenince güncellenir. İlk sayfa önbelleksiz sunucu okumasından, devamı
 * `useCursorPages` (imleç adrese girmez); güncelleme `If-Match` = satırın `etag`'i.
 */
export function BreachList({
  params,
  first,
  me,
}: {
  params: AdminListBreachesParams;
  first: CursorPage<BreachDTO>;
  me: string;
}) {
  const t = useTranslations('admin.privacy.breaches');
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  const pages = useCursorPages<BreachDTO>(first, (cursor) =>
    adminListBreaches({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
  );
  return (
    <>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      {pages.items.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {pages.items.map((b) => (
          <CardListItem key={b.breach_id}>
            <Breach
              breach={b}
              me={me}
              onChanged={(key) => {
                setNotice(t(key));
                router.refresh();
              }}
            />
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}

function Breach({
  breach: b,
  me,
  onChanged,
}: {
  breach: BreachDTO;
  me: string;
  onChanged: (key: 'updated' | 'closed') => void;
}) {
  const t = useTranslations('admin.privacy.breaches');
  const version = useEtagVersion(b.etag);
  const closed = b.status === 'closed';
  return (
    <article aria-labelledby={`breach-${b.breach_id}`}>
      <h2 id={`breach-${b.breach_id}`}>
        {b.title} · {t(`statuses.${b.status}`)}
      </h2>
      <BreachClockText
        clock={breachClock(b)}
        authorityDeadline={b.authority_deadline_at}
        controllerDeadline={b.controller_deadline_at}
      />
      <DescriptionList>
        <dt>{t('detectedAt')}</dt>
        <dd>
          <DateTime iso={b.detected_at} />
        </dd>
        <dt>{t('categories')}</dt>
        <dd>{b.data_categories.length ? b.data_categories.join(', ') : t('noCategories')}</dd>
        <dt>{t('affectedEstimate')}</dt>
        <dd>{b.affected_estimate ?? t('unknown')}</dd>
        <dt>{t('owner')}</dt>
        <dd>
          <ActorRef userId={b.owner_user_id} me={me} />
        </dd>
        {b.closed_at ? (
          <>
            <dt>{t('closedAt')}</dt>
            <dd>
              <DateTime iso={b.closed_at} />
            </dd>
          </>
        ) : null}
      </DescriptionList>
      <p>{b.description}</p>
      {closed ? null : (
        <Fragment key={version.generation}>
          <StaleNotice stale={version.stale} />
          <ToggleSection label={t('edit')}>
            {(close) => (
              <BreachUpdateForm
                breach={b}
                version={version}
                onCancel={close}
                onDone={() => {
                  close();
                  onChanged('updated');
                }}
              />
            )}
          </ToggleSection>
          <BreachClose
            breachId={b.breach_id}
            version={version}
            onDone={() => onChanged('closed')}
          />
        </Fragment>
      )}
    </article>
  );
}
