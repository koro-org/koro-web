'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ActionButton } from '@/components/actions/action-button';
import { ToggleAction } from '@/features/me/components/toggle-action';
import { joinClub } from '@/lib/api/generated/endpoints/orgs/orgs';
import type { JoinRequestDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';

/**
 * Oturumlu okurun org eylemleri (public kulüp/şirket sayfası): kulübe katıl, takip et/bırak, sessize al/aç. Go bu
 * sayfada okurun takip/üyelik durumunu döndürmediği için düğmeler açma eylemiyle başlar (uçlar idempotent; zaten
 * üyeyse Go `orgs.already_member` der). Durum yalnız bu bileşendedir; sayfa önbelleği değişmez.
 */
export function OrgActionButtons({ orgId, joinable }: { orgId: string; joinable: boolean }) {
  const t = useTranslations('follows.actions');
  return (
    <ul>
      {joinable ? (
        <li>
          <JoinClubButton clubId={orgId} />
        </li>
      ) : null}
      <li>
        <ToggleAction
          on={{ kind: 'follow', orgId }}
          off={{ kind: 'unfollow', orgId }}
          labels={{
            turnOn: t('follow'),
            turnOff: t('unfollow'),
            onStatus: t('followed'),
            offStatus: t('unfollowed'),
          }}
        />
      </li>
      <li>
        <ToggleAction
          on={{ kind: 'mute', orgId }}
          off={{ kind: 'unmute', orgId }}
          labels={{
            turnOn: t('mute'),
            turnOff: t('unmute'),
            onStatus: t('muted'),
            offStatus: t('unmuted'),
          }}
        />
      </li>
    </ul>
  );
}

/** Kulübe katılma isteği (`joinClub`): açık kulüpte üyelik hemen etkin, onaylı kulüpte yönetici onayı bekler. */
function JoinClubButton({ clubId }: { clubId: string }) {
  const t = useTranslations('follows.actions');
  const [result, setResult] = useState<JoinRequestDTO['status']>();
  if (result) return <p role="status">{t(result === 'active' ? 'joined' : 'joinPending')}</p>;
  return (
    <ActionButton
      run={async () => okData(await joinClub(clubId, {}))}
      onDone={(membership) => setResult(membership.status)}
    >
      {t('join')}
    </ActionButton>
  );
}
