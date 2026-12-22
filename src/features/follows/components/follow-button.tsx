'use client';

import { UserCheckIcon, UserPlusIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { OnayPenceresi } from '@/components/koro/onay-penceresi';
import { buttonVariants } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { runMeAction } from '@/features/me/actions';
import { useApiAction } from '@/lib/actions/use-api-action';
import { useKeyTranslator } from '@/lib/forms/key-translator';

/**
 * Kulüp ve üniversite başlığının takip düğmesi (koro-design S1 `koro-profil-basligi__eylemler`): takip etmiyorsa
 * birincil "Takip et" (hemen, toast "… takip ediliyor."), ediyorsa ikincil "Takip ediliyor" → onay penceresi
 * ("Takibi bırakmak istiyor musun?" · Vazgeç · Takibi bırak). Başlangıç durumu okurun ilişkisinden (BE-122).
 */
export function FollowButton({
  orgId,
  name,
  initial,
  size = 'default',
  tone = 'default',
}: {
  orgId: string;
  /** Kuruluşun adı (toast metni). */
  name: string;
  initial: boolean;
  size?: 'default' | 'sm';
  /** "Takip et"in görünüşü: birincil (başlık) ya da sessiz (gönderi sayfası, S1 `koro-dugme--sessiz`). */
  tone?: 'default' | 'secondary';
}) {
  const t = useTranslations('follows.actions');
  const { tk } = useKeyTranslator();
  const action = useApiAction();
  const [following, setFollowing] = useState(initial);
  const [confirming, setConfirming] = useState(false);

  async function follow() {
    const result = await action.run(() => runMeAction({ kind: 'follow', orgId }));
    if (!result.ok) return;
    setFollowing(true);
    toast.success(t('followToast', { name }));
  }
  async function unfollow() {
    const result = await action.run(() => runMeAction({ kind: 'unfollow', orgId }));
    if (!result.ok) return;
    setFollowing(false);
    setConfirming(false);
    toast.info(t('unfollowed'));
  }

  return (
    <>
      <button
        type="button"
        aria-disabled={action.blocked || undefined}
        onClick={() => {
          if (action.blocked) return;
          if (following) setConfirming(true);
          else void follow();
        }}
        className={buttonVariants({ variant: following ? 'secondary' : tone, size })}
      >
        {following ? <UserCheckIcon aria-hidden="true" /> : <UserPlusIcon aria-hidden="true" />}
        {following ? t('following') : t('follow')}
      </button>
      {!confirming && action.errorKey ? (
        <span role="alert" className="text-sm font-medium text-destructive">
          {tk(action.errorKey)}
        </span>
      ) : null}
      <OnayPenceresi
        open={confirming}
        onOpenChange={setConfirming}
        title={t('unfollowTitle')}
        body={t('unfollowBody')}
        cancel={t('cancel')}
        confirm={t('unfollow')}
        onConfirm={() => void unfollow()}
        pending={action.pending}
        error={action.errorKey ? tk(action.errorKey) : undefined}
      />
    </>
  );
}
