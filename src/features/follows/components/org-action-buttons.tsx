'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useCallback, useState } from 'react';

import { ActionButton } from '@/components/actions/action-button';
import { MoreActions } from '@/components/koro/more-actions';
import { actionBarClassName } from '@/components/ui/action-bar';
import { Badge } from '@/components/ui/badge';
import { ReportAction } from '@/features/feed/components/report-action';
import { ToggleAction } from '@/features/me/components/toggle-action';
import { listMyOrgRelations } from '@/lib/api/generated/endpoints/feed/feed';
import { joinClub } from '@/lib/api/generated/endpoints/orgs/orgs';
import { okData } from '@/lib/api/http';
import { cn } from '@/lib/utils';

import { NO_RELATION, type OrgRelation, toOrgRelation } from '../relations';
import { FollowButton } from './follow-button';

/**
 * Oturumlu okurun org eylemleri (public kulüp/şirket sayfası): kulübe katıl, takip et/bırak, sessize al/aç, kuruluşu
 * şikâyet et (WEB-035; liste kartında yok). Başlangıç
 * durumu okurun ilişkisinden (`initial`, `listMyOrgRelations`; BE-122): takipteyse "Takibi bırak", üyeyse ya da
 * isteği bekliyorsa katıl düğmesi yerine durum. Okunamadıysa açma eylemiyle başlar (uçlar idempotent). Durum yalnız
 * bu bileşendedir; sayfa önbelleği değişmez.
 *
 * Düğmeler aynı ilişkiyi paylaşır (WEB-178, UX R-008 E9): üyelik hemen etkin olunca Go, hassas olmayan kulüpte
 * takibi arka planda ekleyebilir. Üyeliğe bakıp takip varsayılmaz; ilişki sunucudan yeniden okunur
 * (`listMyOrgRelations`) ve takip ile sessize alma düğmeleri o sonuçla yeniden başlar. Takip henüz görünmüyorsa bir
 * kez daha (`RELATION_RECHECK_MS` sonra) okunur; yine yoksa "Takip et" kalır (basmak zararsız: uç idempotent). Onay
 * bekleyen istek takip değiştirmez, okuma yapılmaz.
 */
/** Etkin üyelikten sonra otomatik takibin arka planda yazılması için ikinci okumaya kadar beklenen süre. */
export const RELATION_RECHECK_MS = 1500;

/** Okurun bu org'la güncel ilişkisi (sunucunun kararı); okunamazsa `undefined` (eldeki durum kalır). */
async function readRelation(orgId: string): Promise<OrgRelation | undefined> {
  try {
    const response = await listMyOrgRelations({ org_id: [orgId] });
    if (response.status !== 200) return undefined;
    const item = response.data.items.find((r) => r.org_id === orgId);
    return item ? toOrgRelation(item) : undefined;
  } catch {
    return undefined;
  }
}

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
  const [relation, setRelation] = useState(initial);
  // Sunucudan yeni ilişki gelince takip ve sessize alma düğmeleri yeni başlangıç durumuyla yeniden kurulur.
  const [round, setRound] = useState(0);
  const onJoined = useCallback(
    async (status: 'active' | 'pending') => {
      if (status !== 'active') return;
      let next = await readRelation(orgId);
      if (next && next.membership === 'active' && !next.following) {
        await new Promise((resolve) => setTimeout(resolve, RELATION_RECHECK_MS));
        next = (await readRelation(orgId)) ?? next;
      }
      if (!next) return;
      setRelation(next);
      setRound((r) => r + 1);
    },
    [orgId],
  );
  const follow = (
    <ToggleAction
      key={`follow-${round}`}
      on={{ kind: 'follow', orgId }}
      off={{ kind: 'unfollow', orgId }}
      initial={relation.following}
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
      key={`mute-${round}`}
      on={{ kind: 'mute', orgId }}
      off={{ kind: 'unmute', orgId }}
      initial={relation.muted}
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
        <FollowButton
          key={`follow-${round}`}
          orgId={orgId}
          name={name ?? ''}
          initial={relation.following}
        />
        {joinable ? (
          <div data-slot="org-join">
            <JoinClubButton clubId={orgId} membership={initial.membership} onJoined={onJoined} />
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
          <JoinClubButton clubId={orgId} membership={initial.membership} onJoined={onJoined} />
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
  onJoined,
}: {
  clubId: string;
  membership: OrgRelation['membership'];
  /** İstek kabul edildi: etkin üyelikte kardeş düğmeler ilişkiyi sunucudan yeniden okur. */
  onJoined?: (status: 'active' | 'pending') => Promise<void> | void;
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
        const status = m.status === 'active' ? 'active' : 'pending';
        setJustJoined(true);
        setResult(status);
        void onJoined?.(status);
      }}
    >
      {t('join')}
    </ActionButton>
  );
}
