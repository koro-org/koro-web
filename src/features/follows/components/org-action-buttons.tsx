'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';

import { ActionButton } from '@/components/actions/action-button';
import { MoreActions } from '@/components/koro/more-actions';
import { actionBarClassName } from '@/components/ui/action-bar';
import { Badge } from '@/components/ui/badge';
import { ReportAction } from '@/features/feed/components/report-action';
import { ToggleAction } from '@/features/me/components/toggle-action';
import { joinClub } from '@/lib/api/generated/endpoints/orgs/orgs';
import { okData } from '@/lib/api/http';
import { cn } from '@/lib/utils';

import { NO_RELATION, type OrgRelation } from '../relations';
import { FollowButton } from './follow-button';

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
  followVariant = 'secondary',
  layout = 'page',
  initial = NO_RELATION,
  name,
  more,
}: {
  orgId: string;
  /** Kuruluşun adı (başlıktaki takip düğmesinin toast metni). */
  name?: string;
  joinable: boolean;
  /** Liste kartı: yalnız takip et/bırak. */
  followOnly?: boolean;
  /** `followOnly`'de "Takip et"in görünüşü (sessiz ya da boş durumda birincil); "Takibi bırak" hep sessiz. */
  followVariant?: 'default' | 'secondary';
  /**
   * `header` (kulüp ve üniversite başlığı, WEB-100; 07 ilke 3): "Takip et" tek birincil düğme, yanında ikincil
   * "Kulübe katıl" (koro-design#3 A6), sessize al ve şikâyet `⋯` menüsünde. `page`: eski eylem satırı (şirket sayfası).
   */
  layout?: 'page' | 'header';
  initial?: OrgRelation;
  /** `header`'da `⋯` menüsünün sonuna eklenen öğeler (kulüpte "Yönetici olmak için başvur", D2). */
  more?: ReactNode;
}) {
  const t = useTranslations('follows.actions');
  const header = layout === 'header';
  const follow = (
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
      {...(header
        ? { appearance: { on: { variant: 'default' }, off: { variant: 'outline' } } }
        : followOnly
          ? {
              appearance: {
                on: { variant: followVariant, size: 'sm' },
                off: { variant: 'secondary', size: 'sm' },
              },
            }
          : {})}
    />
  );
  const mute = (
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
  );
  const report = <ReportAction target={{ target_type: 'org', target_id: orgId }} />;
  if (header) {
    // S1 başlığı (WEB-109): "Takip et" / "Takip ediliyor" (bırakma onaylı) tek birincil eylem, yanında ikincil
    // "Kulübe katıl" (A6); sessize al ve şikâyet `⋯` menüsünde (prototipte yok, işlev korunur).
    return (
      <>
        <FollowButton orgId={orgId} name={name ?? ''} initial={initial.following} />
        {joinable ? (
          <div data-slot="org-join">
            <JoinClubButton clubId={orgId} membership={initial.membership} />
          </div>
        ) : null}
        <MoreActions label={t('more')}>
          {mute}
          {report}
          {more}
        </MoreActions>
      </>
    );
  }
  return (
    <ul className={cn(actionBarClassName, followOnly && 'my-0')}>
      {joinable ? (
        <li>
          <JoinClubButton clubId={orgId} membership={initial.membership} />
        </li>
      ) : null}
      <li>{follow}</li>
      {followOnly ? null : (
        <>
          <li>{mute}</li>
          <li>{report}</li>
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
