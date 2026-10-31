'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';

import { ActionButton } from '@/components/actions/action-button';
import { QueryStatus } from '@/components/actions/query-status';
import { QrCode } from '@/components/qr-code';
import { actionBarClassName } from '@/components/ui/action-bar';
import { cardClassName } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import {
  getMyTicket,
  reissueMyTicket,
  resendMyTicket,
} from '@/lib/api/generated/endpoints/events/events';
import { useEphemeralRead } from '@/lib/api/ephemeral';
import { okData } from '@/lib/api/http';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { cn } from '@/lib/utils';

/**
 * Bilet (`getMyTicket`). Go'nun verdiği biçim: kapıda okutulacak QR yükü (`qr_payload`, `KORO1:<token>`) ve QR
 * okunamazsa söylenecek 8 karakterlik elle giriş kodu (`manual_code`). Yük **taşıyıcı kimlik bilgisidir**: tarayıcıdan
 * ham fonksiyonla okunur (`useEphemeralRead`; TanStack önbelleği yok), yalnız bu bileşenin belleğinde durur ve
 * sökülünce silinir; sunucuda çizilmez, URL'ye/loga yazılmaz. QR tarayıcıda SVG olarak çizilir (`QrCode`, Q-19);
 * yük metin olarak sayfaya yazılmaz.
 *
 * Eylemler: aynı bileti e-postayla yeniden gönder (`resendMyTicket`, 202; saatte en çok 3) ve yeni bilet üret
 * (`reissueMyTicket`; eski QR ve kod geçersiz olur, onay ister). Her bilinçli tık yeni `Idempotency-Key`.
 */
export function TicketPanel({ registrationId }: { registrationId: string }) {
  const t = useTranslations('myEvents.ticket');
  const format = useFormatter();
  const query = useEphemeralRead(registrationId, async (signal) =>
    okData(await getMyTicket(registrationId, { signal })),
  );
  const resendKey = useIdempotencyKeeper();
  const reissueKey = useIdempotencyKeeper();
  const [resent, setResent] = useState(false);
  const [reissued, setReissued] = useState(false);

  const ticket = query.data;
  if (!ticket) return <QueryStatus query={query} loading={t('loading')} />;

  return (
    <section aria-labelledby="ticket-title" className={cn(cardClassName, 'mx-auto max-w-md')}>
      <h2 id="ticket-title">{ticket.event.title}</h2>
      <p className="text-muted-foreground">
        <time dateTime={ticket.event.starts_at}>
          {format.dateTime(new Date(ticket.event.starts_at), {
            dateStyle: 'long',
            timeStyle: 'short',
            timeZone: ticket.event.display_timezone,
          })}
        </time>
        {ticket.event.location_name ? ` · ${ticket.event.location_name}` : null}
      </p>
      <QrCode value={ticket.qr_payload} label={t('qrLabel')} />
      <DescriptionList className="mt-4">
        <dt>{t('manualCode')}</dt>
        <dd>
          <code className="rounded bg-muted px-2 py-1 font-mono text-lg tracking-wider">
            {ticket.manual_code}
          </code>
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
      </DescriptionList>
      <p className="text-sm text-muted-foreground">{t('qrNote')}</p>
      <p className="text-sm text-muted-foreground">{t('secretNote')}</p>
      {reissued ? (
        <p role="status" className="text-sm font-medium text-success">
          {t('reissued')}
        </p>
      ) : null}
      {resent ? (
        <p role="status" className="text-sm font-medium text-success">
          {t('resent')}
        </p>
      ) : null}
      <ul className={actionBarClassName}>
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
              query.replace(next);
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
