'use client';

import { useTranslations } from 'next-intl';

import { buttonVariants } from '@/components/ui/button';

/** Şikâyet formunun "Vazgeç"i: alanlar inerken ve inemezse de çizilir. */
export function ReportCancel({ onCancel }: { onCancel: () => void }) {
  const t = useTranslations('appShell.actions');
  return (
    <button type="button" onClick={onCancel} className={buttonVariants({ variant: 'outline' })}>
      {t('cancel')}
    </button>
  );
}
