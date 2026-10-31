import { getTranslations } from 'next-intl/server';

import { actionBarClassName } from '@/components/ui/action-bar';
import { ToggleAction } from '@/features/me/components/toggle-action';
import type { ViewerDTO } from '@/lib/api/generated/model';

import { HiddenPostToggle, HidePostButton } from './hide-post-button';
import { ReportAction } from './report-action';

/** Gizle eyleminin biçimi: akışta kart düşer, gönderi sayfasında yerinde durum, gizlediklerimde geri al. */
export type PostHideMode = 'refresh' | 'status' | 'undo';

/**
 * Oturumlu okurun gönderi eylemleri (WEB-005 + WEB-035): beğen, kaydet, gizle, şikâyet et. Çağıran yalnız oturumlu
 * okurda çizer (`viewer` = Go'nun oturumlu okur alanı; ipucu, gerçek denetim Go'da). `viewer` bilinmiyorsa
 * beğen/kaydet açma eylemiyle başlar (uçlar idempotent). `hide`: `refresh` akışta kartı düşürür, `status` gönderi
 * sayfasında yerinde duyurur, `undo` gizlediklerim listesinde geri alır (WEB-038); verilmezse gizle yok (kaydedilenler).
 */
export async function PostReaderActions({
  postId,
  viewer,
  hide,
}: {
  postId: string;
  viewer?: ViewerDTO;
  hide?: PostHideMode;
}) {
  const t = await getTranslations('feed');
  return (
    <ul className={actionBarClassName}>
      <li>
        <ToggleAction
          on={{ kind: 'like', postId }}
          off={{ kind: 'unlike', postId }}
          initial={viewer?.liked}
          labels={{
            turnOn: t('like'),
            turnOff: t('unlike'),
            onStatus: t('liked'),
            offStatus: t('unliked'),
          }}
        />
      </li>
      <li>
        <ToggleAction
          on={{ kind: 'save', postId }}
          off={{ kind: 'unsave', postId }}
          initial={viewer?.saved}
          labels={{
            turnOn: t('save'),
            turnOff: t('unsave'),
            onStatus: t('saved'),
            offStatus: t('unsaved'),
          }}
        />
      </li>
      {hide ? (
        <li>
          {hide === 'undo' ? (
            <HiddenPostToggle postId={postId} />
          ) : (
            <HidePostButton postId={postId} refresh={hide === 'refresh'} />
          )}
        </li>
      ) : null}
      <li>
        <ReportAction target={{ target_type: 'post', target_id: postId }} />
      </li>
    </ul>
  );
}
