'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { KoroSheet, KoroSheetContent, KoroSheetTrigger } from '@/components/koro/koro-sheet';
import { buttonVariants } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';

import { DataRequestForm } from './data-requests';

/**
 * "Talep oluştur" (koro-design B27 `#talep-yeni`, WEB-111): KVKK md. 11 talep formu sheet'te. Hesap › "Hesabımı kapat"
 * buraya silme türü seçili ve açık gelir (`?talep=silme`; silme yeniden kimlik doğrulaması ister). Talep alınınca
 * sheet kapanır, "Talebin alındı." bildirimi çıkar.
 */
export function DataRequestSheet({
  mfaEnabled,
  erasure = false,
}: {
  mfaEnabled: boolean;
  /** Silme (hesabı kapatma) talebiyle açık başla. */
  erasure?: boolean;
}) {
  const t = useTranslations('kvkk.requests');
  const [open, setOpen] = useState(erasure);
  return (
    <KoroSheet open={open} onOpenChange={setOpen}>
      <KoroSheetTrigger className={buttonVariants({ size: 'sm' })}>
        {t('newButton')}
      </KoroSheetTrigger>
      <KoroSheetContent title={t('newTitle')}>
        <DataRequestForm
          mfaEnabled={mfaEnabled}
          initialType={erasure ? 'erasure' : 'access'}
          onCreated={() => {
            setOpen(false);
            toast.success(t('created'));
          }}
        />
      </KoroSheetContent>
    </KoroSheet>
  );
}
