'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { serviceWorkerAllowed } from '@/features/pwa/worker';
import type { WebPushConfigDTO } from '@/lib/api/generated/model';
import { ApiError } from '@/lib/api/http';
import { problemMessageKey } from '@/lib/api/problems';
import { useKeyTranslator } from '@/lib/forms/use-api-form';

import {
  enableWebPush,
  removeWebPush,
  webPushState,
  type WebPushState,
  WebPushUnavailable,
} from '../client';

/**
 * Bildirim ayarlarında "Tarayıcı bildirimleri" bölümü (WEB-058). Go web push'u kapattıysa (`enabled=false`) sayfa bu
 * bölümü hiç çizmez. İzin istemi yalnız "Aç" düğmesiyle; açılışta yalnız durum okunur (izin, yerel kayıt, abonelik).
 * Hangi bildirimlerin tarayıcıya geleceği tercih tablosunun `web_push` kanalıdır (aşağıdaki form).
 */
type Note = { key: string; variant: 'info' | 'destructive' } | undefined;

export function WebPushSettings({
  config,
  userId,
  serviceWorker,
}: {
  config: WebPushConfigDTO;
  userId: string;
  /** `KORO_SERVICE_WORKER` (sunucudan); üretim derlemesi koşulu `serviceWorkerAllowed`'da. */
  serviceWorker: boolean;
}) {
  const t = useTranslations('settings.notifications.webPush');
  const { tk, has } = useKeyTranslator();
  const [state, setState] = useState<WebPushState>();
  const [note, setNote] = useState<Note>();
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const allowed = serviceWorkerAllowed(serviceWorker);

  useEffect(() => {
    let live = true;
    webPushState(config, userId, allowed)
      .catch((): WebPushState => 'off')
      .then((next) => {
        if (live) setState(next);
      });
    return () => {
      live = false;
    };
  }, [config, userId, allowed]);

  const run = async (action: () => Promise<Note>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setNote(undefined);
    try {
      setNote(await action());
    } catch (error) {
      setNote({
        key:
          error instanceof WebPushUnavailable
            ? 'settings.notifications.webPush.states.unsupported'
            : error instanceof ApiError
              ? problemMessageKey(error, has)
              : 'settings.notifications.webPush.failed',
        variant: 'destructive',
      });
    } finally {
      setState(await webPushState(config, userId, allowed).catch((): WebPushState => 'off'));
      inFlight.current = false;
      setBusy(false);
    }
  };

  const enable = () =>
    run(async () => {
      const result = await enableWebPush(config, userId);
      return result === 'dismissed'
        ? { key: 'settings.notifications.webPush.dismissed', variant: 'info' }
        : undefined;
    });

  const disable = () =>
    run(async () => {
      await removeWebPush();
      return undefined;
    });

  return (
    <section aria-labelledby="web-push-title" className="space-y-3">
      <h2 id="web-push-title">{t('title')}</h2>
      <p>{t('intro')}</p>
      {state === undefined ? null : (
        <>
          <p role="status">{t(`states.${state}`)}</p>
          {state === 'off' ? (
            <Button type="button" onClick={() => void enable()} aria-disabled={busy || undefined}>
              {t('enable')}
            </Button>
          ) : null}
          {state === 'on' ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => void disable()}
              aria-disabled={busy || undefined}
            >
              {t('disable')}
            </Button>
          ) : null}
        </>
      )}
      {note ? (
        <Notice role={note.variant === 'destructive' ? 'alert' : 'status'} variant={note.variant}>
          {tk(note.key)}
        </Notice>
      ) : null}
    </section>
  );
}
