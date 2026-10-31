import { useTranslations } from 'next-intl';

import { DescriptionList } from '@/components/ui/description-list';

import { DateTime } from '../../components/date-time';
import type { BreachClock, DsrDeadline, NoticeClock } from '../deadlines';

/**
 * Yasal süre göstergeleri (WEB-018): değerler Go'nun (`days_left`, `due_at`, `authority_hours_left`, `controller_hours_left`, son
 * tarihler);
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
  return (
    <DescriptionList>
      <dt>{t('authority')}</dt>
      <dd>
        <NoticeClockText clock={clock.authority} deadline={authorityDeadline} kind="authority" />
      </dd>
      <dt>{t('controller')}</dt>
      <dd>
        <NoticeClockText clock={clock.controller} deadline={controllerDeadline} kind="controller" />
      </dd>
    </DescriptionList>
  );
}

/** Tek bildirim saati: Kurul (`authority…`) ya da veri sorumlusu (`controller…`) metin anahtarlarıyla. */
function NoticeClockText({
  clock: c,
  deadline,
  kind,
}: {
  clock: NoticeClock;
  deadline: string;
  kind: 'authority' | 'controller';
}) {
  const t = useTranslations('admin.privacy.deadlines');
  if (c.state === 'notified') {
    return (
      <>
        {t(`${kind}Notified`)} <DateTime iso={c.at} />
      </>
    );
  }
  if (c.state === 'closedUnnotified') return t(`${kind}ClosedUnnotified`);
  const text =
    c.state === 'overdue'
      ? t(`${kind}Overdue`, { hours: -c.hoursLeft })
      : t(`${kind}Left`, { hours: c.hoursLeft });
  return (
    <>
      {c.state === 'running' ? text : <strong>{text}</strong>} · {t('deadline')}{' '}
      <DateTime iso={deadline} />
    </>
  );
}
