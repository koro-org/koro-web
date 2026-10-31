'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ActionButton } from '@/components/actions/action-button';
import { actionBarClassName } from '@/components/ui/action-bar';
import { Badge } from '@/components/ui/badge';
import { ReportAction } from '@/features/feed/components/report-action';
import { ToggleAction } from '@/features/me/components/toggle-action';
import { joinClub } from '@/lib/api/generated/endpoints/orgs/orgs';
import { okData } from '@/lib/api/http';

import { NO_RELATION, type OrgRelation } from '../relations';

/**
 * Oturumlu okurun org eylemleri (public kulüp/şirket sayfası): kulübe katıl, takip et/bırak, sessize al/aç, kuruluşu
 * şikâyet et (WEB-035; liste kartında yok). Başlangıç
 * durumu okurun ilişkisinden (`initial`, `listMyOrgRelations`; BE-122): takipteyse "Takibi bırak", üyeyse ya da
 * isteği bekliyorsa katıl düğmesi yerine durum. Okunamadıysa açma eylemiyle başlar (uçlar idempotent). Durum yalnız
 * bu bileşendedir; sayfa önbelleği değişmez.
 */
export function OrgActionButtons({
  orgId,
  joinable,
  followOnly = false,
  initial = NO_RELATION,
}: {
  orgId: string;
  joinable: boolean;
  /** Liste kartı: yalnız takip et/bırak. */
  followOnly?: boolean;
  initial?: OrgRelation;
}) {
  const t = useTranslations('follows.actions');
  return (
    <ul className={actionBarClassName}>
      {joinable ? (
        <li>
          <JoinClubButton clubId={orgId} membership={initial.membership} />
        </li>
      ) : null}
      <li>
        <ToggleAction
          on={{ kind: 'follow', orgId }}
          off={{ kind: 'unfollow', orgId }}
          initial={initial.following}
          labels={{
            turnOn: t('follow'),
            turnOff: t('unfollow'),
            onStatus: t('followed'),
            offStatus: t('unfollowed'),
          }}
        />
      </li>
      {followOnly ? null : (
        <>
          <li>
            <ToggleAction
              on={{ kind: 'mute', orgId }}
              off={{ kind: 'unmute', orgId }}
              initial={initial.muted}
              labels={{
                turnOn: t('mute'),
                turnOff: t('unmute'),
                onStatus: t('muted'),
                offStatus: t('unmuted'),
              }}
            />
          </li>
          <li>
            <ReportAction target={{ target_type: 'org', target_id: orgId }} />
          </li>
        </>
      )}
    </ul>
  );
}

/**
 * Kulübe katılma isteği (`joinClub`): açık kulüpte üyelik hemen etkin, onaylı kulüpte yönetici onayı bekler. Üyeyse
 * ya da istek bekliyorsa düğme yerine durum (ayrılma/geri çekme "Üyeliklerim"de).
 */
function JoinClubButton({
  clubId,
  membership,
}: {
  clubId: string;
  membership: OrgRelation['membership'];
}) {
  const t = useTranslations('follows.actions');
  const [result, setResult] = useState<'pending' | 'active' | undefined>(
    membership === 'none' ? undefined : membership,
  );
  const [justJoined, setJustJoined] = useState(false);
  if (result === 'active') {
    return (
      <Badge role="status" variant="success">
        {t(justJoined ? 'joined' : 'member')}
      </Badge>
    );
  }
  if (result === 'pending') {
    return (
      <Badge role="status" variant="warning">
        {t(justJoined ? 'joinPending' : 'joinAwaiting')}
      </Badge>
    );
  }
  return (
    <ActionButton
      run={async () => okData(await joinClub(clubId, {}))}
      onDone={(m) => {
        setJustJoined(true);
        setResult(m.status === 'active' ? 'active' : 'pending');
      }}
    >
      {t('join')}
    </ActionButton>
  );
}
