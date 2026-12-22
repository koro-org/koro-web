'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { SectionCard } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ActionCode } from '@/features/audit/components/action-code';
import { useActionName } from '@/features/audit/components/action-name';
import { listMySecurityEvents } from '@/lib/api/generated/endpoints/audit/audit';
import type { SecurityEventDTO, SecurityEventList } from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';

/** Yeni girişin kapattığı eski oturum (BE-307): kod "çıkış" kodudur ama kişi çıkış yapmadı. */
const SESSION_REPLACED = 'session_replaced';

/**
 * Hesabımın güvenlik olayları (`listMySecurityEvents`): giriş, parola, oturum, MFA, rıza olayları; hesaba yapılan
 * reddedilmiş girişler (kim yaptıysa; ardışık aynı nedenli denemeler tek satır) ve destek ekibinin acil erişimleri
 * (gerekçesiyle). Ağ bilgisi (IP öneki, tarayıcı ailesi) yalnız kendi isteklerinde gelir. Eylem adları denetim
 * ekranlarıyla ortak sözlükten (`audit.actions`), neden kodları `security.events.reasons`'tan gelir; çevirisi olmayan kod
 * olduğu gibi, acil erişim gerekçesi serbest metin olarak gösterilir.
 */
export function SecurityEvents({ first }: { first: SecurityEventList }) {
  const t = useTranslations('security.events');
  const actionName = useActionName();
  const format = useFormatter();
  const pages = useCursorPages<SecurityEventDTO>(first, (cursor) =>
    listMySecurityEvents({ cursor }),
  );
  const when = (value: string) =>
    format.dateTime(new Date(value), { dateStyle: 'medium', timeStyle: 'short' });
  const label = (key: string, fallback: string) =>
    t.has(key as never) ? t(key as never) : fallback;

  return (
    <SectionCard aria-labelledby="security-events-title">
      <h2 id="security-events-title">{t('title')}</h2>
      {pages.items.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <ol className="mb-4 list-none divide-y rounded-lg border bg-card p-0 text-sm [&>li]:px-4 [&>li]:py-2">
        {pages.items.map((e, i) => (
          <li key={`${e.occurred_at}-${e.action}-${i}`}>
            <p>
              <time dateTime={e.occurred_at}>{when(e.occurred_at)}</time>
              {' · '}
              {e.reason === SESSION_REPLACED
                ? t('sessionReplaced')
                : (actionName(e.action) ?? <ActionCode action={e.action} />)}
              {' · '}
              {t(`outcomes.${e.outcome}`)}
            </p>
            {e.break_glass ? (
              <p>
                {t('breakGlass')} {e.reason ? <q>{e.reason}</q> : null}
              </p>
            ) : e.reason ? (
              <p>
                {t('reason')} {label(`reasons.${e.reason}`, e.reason)}
              </p>
            ) : null}
            {e.attempts && e.attempts > 1 ? (
              <p>
                {t('attempts', { count: e.attempts })}
                {e.first_occurred_at ? (
                  <>
                    {' '}
                    {t('firstAttempt')}{' '}
                    <time dateTime={e.first_occurred_at}>{when(e.first_occurred_at)}</time>
                  </>
                ) : null}
              </p>
            ) : null}
            {e.ip_prefix || e.user_agent_family ? (
              <p>{[e.user_agent_family, e.ip_prefix].filter(Boolean).join(' · ')}</p>
            ) : null}
          </li>
        ))}
      </ol>
      <LoadMore pages={pages} />
    </SectionCard>
  );
}
