'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';

import { ActionButton } from '@/components/actions/action-button';
import { QueryStatus } from '@/components/actions/query-status';
import {
  getGetMyTicketQueryKey,
  reissueMyTicket,
  resendMyTicket,
  useGetMyTicket,
} from '@/lib/api/generated/endpoints/events/events';
import type { TicketDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { useIdempotencyKeeper } from '@/lib/idempotency';

/**
 * Bilet (`getMyTicket`). Go'nun verdiği biçim: kapıda okutulacak QR yükü (`qr_payload`, `KORO1:<token>`) ve QR
 * okunamazsa söylenecek 8 karakterlik elle giriş kodu (`manual_code`). Yük **taşıyıcı kimlik bilgisidir**: tarayıcıdan
 * okunur, sunucuda çizilmez, URL'ye/loga yazılmaz; sorgu önbelleği bileşenle birlikte silinir (`gcTime: 0`). QR
 * görüntüsü bu ticket'ta yok (bağımlılık kararı bekliyor; WEB-005 kararı): elle giriş kodu kapıda geçerlidir.
 *
 * Eylemler: aynı bileti e-postayla yeniden gönder (`resendMyTicket`, 202; saatte en çok 3) ve yeni bilet üret
 * (`reissueMyTicket`; eski QR ve kod geçersiz olur, onay ister). Her bilinçli tık yeni `Idempotency-Key`.
 */
export function TicketPanel({ registrationId }: { registrationId: string }) {
  const t = useTranslations('myEvents.ticket');
  const format = useFormatter();
  const queryClient = useQueryClient();
  const queryKey = getGetMyTicketQueryKey(registrationId);
  const query = useGetMyTicket(registrationId, {
    query: { select: okData, gcTime: 0, staleTime: 0, refetchOnWindowFocus: false },
  });
  const resendKey = useIdempotencyKeeper();
  const reissueKey = useIdempotencyKeeper();
  const [resent, setResent] = useState(false);
  const [reissued, setReissued] = useState(false);

  const ticket = query.data;
  if (!ticket) return <QueryStatus query={query} loading={t('loading')} />;

  const replace = (next: TicketDTO) =>
    queryClient.setQueryData(queryKey, (old: unknown) =>
      old && typeof old === 'object' ? { ...old, data: next } : old,
    );

  return (
    <section aria-labelledby="ticket-title">
      <h2 id="ticket-title">{ticket.event.title}</h2>
      <p>
        <time dateTime={ticket.event.starts_at}>
          {format.dateTime(new Date(ticket.event.starts_at), {
            dateStyle: 'long',
            timeStyle: 'short',
            timeZone: ticket.event.display_timezone,
          })}
        </time>
        {ticket.event.location_name ? ` · ${ticket.event.location_name}` : null}
      </p>
      <dl>
        <dt>{t('manualCode')}</dt>
        <dd>
          <code>{ticket.manual_code}</code>
        </dd>
        <dt>{t('version')}</dt>
        <dd>{ticket.version}</dd>
        <dt>{t('issuedAt')}</dt>
        <dd>
          <time dateTime={ticket.issued_at}>
            {format.dateTime(new Date(ticket.issued_at), {
              dateStyle: 'medium',
              timeStyle: 'short',
            })}
          </time>
        </dd>
      </dl>
      <p>{t('qrNote')}</p>
      <p>{t('secretNote')}</p>
      {reissued ? <p role="status">{t('reissued')}</p> : null}
      {resent ? <p role="status">{t('resent')}</p> : null}
      <ul>
        <li>
          <ActionButton
            run={async () => {
              await resendMyTicket(registrationId, { headers: resendKey.headers() });
              resendKey.reset();
            }}
            onDone={() => setResent(true)}
          >
            {t('resend')}
          </ActionButton>
        </li>
        <li>
          <ActionButton
            confirm={t('reissueConfirm')}
            run={async () => {
              const next = okData(
                await reissueMyTicket(registrationId, { headers: reissueKey.headers() }),
              );
              reissueKey.reset();
              return next;
            }}
            onDone={(next) => {
              replace(next);
              setReissued(true);
            }}
          >
            {t('reissue')}
          </ActionButton>
        </li>
      </ul>
    </section>
  );
}
