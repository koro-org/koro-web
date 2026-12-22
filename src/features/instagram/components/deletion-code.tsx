'use client';

import { useTranslations } from 'next-intl';
import { useSyncExternalStore } from 'react';

import { readDeletionCode } from '../deletion-address';

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

/** Meta'nın verdiği onay kodu (adres parçasından, yalnız geçerli biçimde); yoksa hiçbir şey çizilmez. */
export function DeletionCode() {
  const t = useTranslations('instagram.deletion');
  const code = useSyncExternalStore(
    subscribe,
    () => readDeletionCode(window.location.hash),
    () => undefined,
  );
  if (!code) return null;
  return (
    <div className="rounded-[20px] bg-secondary p-4 text-secondary-foreground">
      <p className="m-0 text-sm">{t('code')}</p>
      <p className="m-0 font-semibold wrap-anywhere">
        <code>{code}</code>
      </p>
    </div>
  );
}
