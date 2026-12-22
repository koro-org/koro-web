'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';

import { ActionButton } from '@/components/actions/action-button';
import { Badge } from '@/components/ui/badge';
import { SectionCard } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { LEGAL_PATHS } from '@/features/legal/paths';
import { Link, useRouter } from '@/i18n/navigation';
import {
  disconnectClubInstagram,
  startClubInstagramConnection,
} from '@/lib/api/generated/endpoints/ingest/ingest';
import type { InstagramConnectionDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { NO_STORE } from '@/lib/download';
import { hardNavigate } from '@/lib/hard-navigate';

import { authorizeHref } from '../authorize';
import { rememberPendingClub } from '../pending-club';

/**
 * "Etkinlik önerileri" sayfasının Instagram bölümü (WEB-152; BE-226, yalnız kulüp yöneticisi): bağlı hesabın durumu,
 * bağlama ve kaldırma. Kısa izin metni Instagram'a gitmeden önce burada, düğmenin yanında. Ortamda Meta ayarı yokken
 * (`available=false`) bölüm çizilmez; yalnız önceden kurulmuş bağlantı görünür kalır ki kulüp kaldırabilsin.
 * Panel kuralı: önbellek yok, ham istek. Onay adresi (`authorize_url`) saklanmaz, yalnız aynı sekmede açılır.
 */
export function InstagramConnection({
  orgId,
  connection,
}: {
  orgId: string;
  connection: InstagramConnectionDTO;
}) {
  const t = useTranslations('instagram');
  const router = useRouter();
  const [removed, setRemoved] = useState<'revoked' | 'manual'>();
  const { available, status, ended_reason } = connection;
  if (!available && status === 'none' && !removed) return null;
  const canConnect = available && status !== 'connected';

  const start = async () => {
    const { authorize_url } = okData(await startClubInstagramConnection(orgId, NO_STORE));
    const href = authorizeHref(authorize_url);
    rememberPendingClub(orgId);
    hardNavigate(href);
  };
  return (
    <SectionCard aria-labelledby="instagram-title" className="flex flex-col gap-3 *:my-0">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="instagram-title" className="my-0">
          {t('title')}
        </h2>
        <StatusBadge connection={connection} />
      </div>
      {removed && status === 'none' ? (
        <Notice role="status">{t(`removed.${removed}`)}</Notice>
      ) : null}
      {status === 'none' ? (
        canConnect && <p>{t('intro')}</p>
      ) : (
        <StatusText connection={connection} />
      )}
      {canConnect ? (
        <p className="text-sm text-muted-foreground">
          {t('consent')}{' '}
          <Link
            href={LEGAL_PATHS.privacy_notice}
            className="font-medium text-primary underline underline-offset-2"
          >
            {t('noticeLink')}
          </Link>
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2 empty:hidden">
        {canConnect ? (
          <ActionButton run={start} appearance={{ variant: 'default' }}>
            {status === 'broken' ? t('reconnect') : t('connect')}
          </ActionButton>
        ) : null}
        {status !== 'none' ? (
          <ActionButton
            run={async () => okData(await disconnectClubInstagram(orgId, NO_STORE))}
            confirm={t('disconnectConfirm')}
            onDone={({ access_revoked }) => {
              // Sahibi izni Instagram'dan zaten kaldırdıysa (`deauthorized`) oraya yeniden göndermez.
              const gone = access_revoked || ended_reason === 'deauthorized';
              setRemoved(gone ? 'revoked' : 'manual');
              router.refresh();
            }}
          >
            {t('disconnect')}
          </ActionButton>
        ) : null}
      </div>
    </SectionCard>
  );
}

function StatusBadge({ connection: { status, reading } }: { connection: InstagramConnectionDTO }) {
  const t = useTranslations('instagram.status');
  if (status === 'none') return null;
  if (status === 'broken') return <Badge variant="destructive">{t('broken')}</Badge>;
  return reading ? (
    <Badge variant="success">{t('connected')}</Badge>
  ) : (
    <Badge variant="warning">{t('notReading')}</Badge>
  );
}

function StatusText({ connection }: { connection: InstagramConnectionDTO }) {
  const t = useTranslations('instagram');
  const format = useFormatter();
  const { status, username, last_read_at, ended_reason } = connection;
  return (
    <>
      {username ? <p className="font-semibold wrap-anywhere">@{username}</p> : null}
      {status === 'broken' ? (
        ended_reason && <p>{t(`ended.${ended_reason}`)}</p>
      ) : (
        <p className="text-sm text-muted-foreground">
          {last_read_at
            ? t('lastRead', {
                time: format.dateTime(new Date(last_read_at), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }),
              })
            : t('neverRead')}
        </p>
      )}
    </>
  );
}
