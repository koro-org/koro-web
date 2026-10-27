'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ActionButton } from '@/components/actions/action-button';
import { runMeAction } from '@/features/me/actions';
import { useRouter } from '@/i18n/navigation';
import { ProblemAudienceProvider } from '@/lib/api/problem-audience';

/**
 * "Bu duyuruyu gizle" (`hidePost`, WEB-035): gönderi okurun akışından çıkar, kuruluş sayfasında ve bağlantısında
 * görünmeye devam eder. Go'da geri alma ucu yok: onay sorusu bunu söyler. Akışta (`refresh`) sayfa sunucuda yeniden
 * çizilir ve kart düşer; gönderi sayfasında yerinde durum duyurulur. Uç idempotent (204).
 */
export function HidePostButton({ postId, refresh }: { postId: string; refresh: boolean }) {
  const t = useTranslations('feed.hide');
  const router = useRouter();
  const [hidden, setHidden] = useState(false);
  if (hidden) return <p role="status">{t('done')}</p>;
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
