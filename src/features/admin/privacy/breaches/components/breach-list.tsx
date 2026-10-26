'use client';

import { useTranslations } from 'next-intl';
import { Fragment, useState } from 'react';

import { StaleNotice } from '@/components/forms/stale-notice';
import { useRouter } from '@/i18n/navigation';
import type { BreachDTO } from '@/lib/api/generated/model';
import { useEtagVersion } from '@/lib/forms/use-etag';

import { ActorRef } from '../../../components/actor-ref';
import { DateTime } from '../../../components/date-time';
import { ToggleSection } from '../../../components/toggle-section';
import { BreachClockText } from '../../components/deadline-text';
import { breachClock } from '../../deadlines';
import { BreachClose, BreachUpdateForm } from './breach-forms';

/**
 * İhlal kayıtları (`adminListBreaches`; DPO + pad). Her kaydın Kurul bildirimi (72 saat) ve veri sorumlusu bildirimi
 * (24 saat) göstergesi Go'nun son tarihlerinden ve kalan saatinden (`breachClock`); sayfa yenilenince güncellenir.
 * İhlal ayrıntısı (açıklama) önbelleksiz sunucu okumasından gelir; güncelleme `If-Match` = satırın `etag`'i.
 * `now` sunucunun okuma anıdır (yalnız veri sorumlusu bildiriminin "geçti" gösterimi için).
 */
export function BreachList({
  breaches,
  me,
  now,
}: {
  breaches: readonly BreachDTO[];
  me: string;
  now: string;
}) {
  const t = useTranslations('admin.privacy.breaches');
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  return (
    <>
      <p role="status">{notice}</p>
      {breaches.length === 0 ? <p>{t('empty')}</p> : null}
      <ul>
        {breaches.map((b) => (
          <li key={b.breach_id}>
            <Breach
              breach={b}
              me={me}
              now={now}
              onChanged={(key) => {
                setNotice(t(key));
                router.refresh();
              }}
            />
          </li>
        ))}
      </ul>
    </>
  );
}

function Breach({
  breach: b,
  me,
  now,
  onChanged,
}: {
  breach: BreachDTO;
  me: string;
  now: string;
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
        clock={breachClock(b, new Date(now))}
        authorityDeadline={b.authority_deadline_at}
        controllerDeadline={b.controller_deadline_at}
      />
      <dl>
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
      </dl>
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
