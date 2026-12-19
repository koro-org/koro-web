'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useRef, useState } from 'react';

import { focusOnMount } from '@/components/forms/focus';
import { useTermsGate } from '@/components/forms/terms-retry';
import { buttonVariants } from '@/components/ui/button';
import {
  HesapBaslik,
  HesapDurumu,
  HesapMetin,
  type HesapSimgesi,
} from '@/features/auth/components/hesap';
import { signInHref } from '@/features/public/components/sign-in-action';
import { Link } from '@/i18n/navigation';
import {
  completeClubInstagramConnection,
  getClubInstagramConnection,
} from '@/lib/api/generated/endpoints/ingest/ingest';
import type { InstagramConnectionDTO } from '@/lib/api/generated/model';
import { ApiError, okData } from '@/lib/api/http';
import { problemMessageKey } from '@/lib/api/problems';
import { NO_STORE } from '@/lib/download';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { CLUB_PANEL_PATH, orgPanelPaths } from '@/lib/routes';

import { takePendingClub } from '../pending-club';
import { type InstagramReturn, takeInstagramReturn } from '../return-address';

/**
 * Instagram onayından dönüş (WEB-152; BE-226). Sayfa açılınca dönüşü ve kulübü **bir kez** alır (adres ve sekme kaydı o
 * anda silinir), kodu aynı oturumla Go'ya gönderir ve sonucu söyler. Kod ve `state` yalnız istek gövdesinde; bileşen
 * durumuna, depoya, loga yazılmaz. İkinci gönderim yok: `state` tek kullanımlıktır, yenilenen sayfa kodu bulamaz ve
 * panelden yeniden başlatmayı söyler. Yanıt gelmediyse (ağ, vekil hatası) istek yinelenmez, bağlantının durumu okunur.
 * Kulüp kaydı yoksa (başka sekme, elle açılan ya da başkasının gönderdiği adres) istek hiç gitmez.
 */
type Outcome =
  | { kind: 'connected'; orgId: string; username?: string }
  | { kind: 'denied' | 'refused' | 'incomplete'; orgId?: string }
  | { kind: 'signIn'; orgId: string }
  | { kind: 'failed'; orgId: string; error: unknown };

const connected = (orgId: string, { username }: InstagramConnectionDTO): Outcome => ({
  kind: 'connected',
  orgId,
  username,
});

async function complete(
  given: InstagramReturn | undefined,
  orgId: string | undefined,
  gate: ReturnType<typeof useTermsGate>,
): Promise<Outcome> {
  if (given?.kind === 'refused') return { kind: given.denied ? 'denied' : 'refused', orgId };
  if (!given || !orgId) return { kind: 'incomplete', orgId };
  const { code, state } = given;
  try {
    return connected(
      orgId,
      okData(await gate(() => completeClubInstagramConnection(orgId, { code, state }, NO_STORE))),
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return { kind: 'signIn', orgId };
    if (!(error instanceof ApiError && error.code)) {
      const now = await getClubInstagramConnection(orgId, NO_STORE)
        .then(okData)
        .catch(() => undefined);
      if (now?.status === 'connected') return connected(orgId, now);
    }
    return { kind: 'failed', orgId, error };
  }
}

export function InstagramReturnView() {
  const t = useTranslations('instagram.return');
  const { tk, has, audience } = useKeyTranslator();
  const gate = useTermsGate();
  const started = useRef(false);
  const [outcome, setOutcome] = useState<Outcome>();

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void complete(takeInstagramReturn(), takePendingClub(), gate).then(setOutcome);
  }, [gate]);

  if (!outcome) {
    return (
      <>
        <HesapBaslik>{t('title')}</HesapBaslik>
        <HesapMetin role="status">{t('working')}</HesapMetin>
      </>
    );
  }

  const suggestions = outcome.orgId
    ? orgPanelPaths('club', outcome.orgId).importedEvents
    : CLUB_PANEL_PATH;
  const result = (icon: HesapSimgesi, title: string, body: ReactNode) => (
    <HesapDurumu
      icon={icon}
      tone={icon === 'hata' ? 'hata' : undefined}
      title={title}
      headingRef={focusOnMount}
      role="status"
      action={
        <Link
          href={outcome.kind === 'signIn' ? signInHref(suggestions) : suggestions}
          className={buttonVariants({ className: 'w-full' })}
        >
          {outcome.kind === 'signIn' ? t('signInLink') : t('backLink')}
        </Link>
      }
    >
      {body}
    </HesapDurumu>
  );
  switch (outcome.kind) {
    case 'connected':
      return result(
        'onay',
        t('connectedTitle'),
        outcome.username ? t('connectedBody', { username: outcome.username }) : null,
      );
    case 'denied':
      return result('bilgi', t('deniedTitle'), t('deniedBody'));
    case 'refused':
      return result('hata', t('failedTitle'), t('refusedBody'));
    case 'incomplete':
      return result('bilgi', t('incompleteTitle'), t('incompleteBody'));
    case 'signIn':
      return result('bilgi', t('signInTitle'), t('signInBody'));
    case 'failed':
      return result('hata', t('failedTitle'), tk(problemMessageKey(outcome.error, has, audience)));
  }
}
