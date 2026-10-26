import { useTranslations } from 'next-intl';

import { DateTime } from '../../components/date-time';
import type { BreachClock, DsrDeadline } from '../deadlines';

/**
 * Yasal süre göstergeleri (WEB-018): değerler Go'nun (`days_left`, `due_at`, `authority_hours_left`, son tarihler);
 * metin yalnız sınıfı ve sayıyı söyler. Gecikmiş/acil durum `<strong>` ile vurgulanır (stil yok).
 */
export function DsrDeadlineText({ deadline, dueAt }: { deadline: DsrDeadline; dueAt: string }) {
  const t = useTranslations('admin.privacy.deadlines');
  if (deadline.state === 'closed') {
    return (
      <>
        {t('dsrClosed')} (<DateTime iso={dueAt} />)
      </>
    );
  }
  const text =
    deadline.state === 'overdue'
      ? t('dsrOverdue', { days: -deadline.daysLeft })
      : t('dsrLeft', { days: deadline.daysLeft });
  return (
    <>
      {deadline.state === 'running' ? text : <strong>{text}</strong>} · {t('dueAt')}{' '}
      <DateTime iso={dueAt} />
    </>
  );
}

export function BreachClockText({
  clock,
  authorityDeadline,
  controllerDeadline,
}: {
  clock: BreachClock;
  authorityDeadline: string;
  controllerDeadline: string;
}) {
  const t = useTranslations('admin.privacy.deadlines');
  const a = clock.authority;
  const c = clock.controller;
  let authority;
  if (a.state === 'notified') {
    authority = (
      <>
        {t('authorityNotified')} <DateTime iso={a.at} />
      </>
    );
  } else if (a.state === 'closedUnnotified') {
    authority = t('authorityClosedUnnotified');
  } else {
    const text =
      a.state === 'overdue'
        ? t('authorityOverdue', { hours: -a.hoursLeft })
        : t('authorityLeft', { hours: a.hoursLeft });
    authority = (
      <>
        {a.state === 'running' ? text : <strong>{text}</strong>} · {t('deadline')}{' '}
        <DateTime iso={authorityDeadline} />
      </>
    );
  }
  const controller =
    c.state === 'notified' ? (
      <>
        {t('controllerNotified')} <DateTime iso={c.at} />
      </>
    ) : (
      <>
        {c.state === 'overdue' ? <strong>{t('controllerOverdue')}</strong> : t('controllerPending')}{' '}
        · {t('deadline')} <DateTime iso={controllerDeadline} />
      </>
    );
  return (
    <dl>
      <dt>{t('authority')}</dt>
      <dd>{authority}</dd>
      <dt>{t('controller')}</dt>
      <dd>{controller}</dd>
    </dl>
  );
}
