'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ActionButton } from '@/components/actions/action-button';
import { runMeAction } from '@/features/me/actions';
import { ToggleAction } from '@/features/me/components/toggle-action';
import { useRouter } from '@/i18n/navigation';
import { ProblemAudienceProvider } from '@/lib/api/problem-audience';

/**
 * "Bu duyuruyu gizle" (`hidePost`, WEB-035): gönderi okurun akışından çıkar, kuruluş sayfasında ve bağlantısında
 * görünmeye devam eder. Onay sorusu bunu ve geri almanın yerini ("Gizlediklerim", `unhidePost`, WEB-038) söyler.
 * Akışta (`refresh`) sayfa sunucuda yeniden çizilir ve kart düşer; gönderi sayfasında yerinde durum duyurulur. Uç
 * idempotent (204).
 */
export function HidePostButton({ postId, refresh }: { postId: string; refresh: boolean }) {
  const t = useTranslations('feed.hide');
  const router = useRouter();
  const [hidden, setHidden] = useState(false);
  if (hidden) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {t('done')}
      </p>
    );
  }
  return (
    <ProblemAudienceProvider audience="reader">
      <ActionButton
        run={() => runMeAction({ kind: 'hide', postId })}
        confirm={t('confirm')}
        onDone={() => (refresh ? router.refresh() : setHidden(true))}
      >
        {t('action')}
      </ActionButton>
    </ProblemAudienceProvider>
  );
}

/**
 * "Gizlediklerim" satırının eylemi (WEB-038, Q-35): gönderi gizli başlar; "Akışımda yeniden göster" `unhidePost`,
 * fikir değişirse aynı düğme yeniden gizler (iki yön de idempotent ve geri alınabilir: onay yok). Sayfa yeniden
 * çizilmez: satır yerinde kalır, geri alınan gönderi sayfa yenilenince listeden çıkar (kaydedilenler kalıbı).
 */
export function HiddenPostToggle({ postId }: { postId: string }) {
  const t = useTranslations('feed.hide');
  return (
    <ProblemAudienceProvider audience="reader">
      <ToggleAction
        on={{ kind: 'hide', postId }}
        off={{ kind: 'unhide', postId }}
        initial
        labels={{
          turnOn: t('action'),
          turnOff: t('undo'),
          onStatus: t('done'),
          offStatus: t('undone'),
        }}
      />
    </ProblemAudienceProvider>
  );
}
