'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { KoroSheet, KoroSheetContent, KoroSheetTrigger } from '@/components/koro/koro-sheet';
import { type ButtonVariants, buttonVariants } from '@/components/ui/button';
import type { StudentProfileSelfDTO } from '@/lib/api/generated/model';

import type { DepartmentOption } from '../catalog';
import { StudentProfileForm } from './student-profile-form';

/**
 * "Profili düzenle" sheet'i (koro-design B21 `#profil-duzenle`, WEB-111): öğrenci profilinin temel alanları
 * (`StudentProfileForm`; yalnız değişen alanlar gider). Kaydedilince kapanır, sayfa yeniden çizilir. Aynı pencere
 * boş bölümün "Hakkında yaz" düğmesinden de açılır (`label`).
 */
export function ProfileEditSheet({
  profile,
  departments,
  label,
  appearance = { variant: 'default' },
}: {
  profile: StudentProfileSelfDTO;
  departments: readonly DepartmentOption[];
  label?: string;
  appearance?: ButtonVariants;
}) {
  const t = useTranslations('profile.page');
  const [open, setOpen] = useState(false);
  return (
    <KoroSheet open={open} onOpenChange={setOpen}>
      <KoroSheetTrigger className={buttonVariants(appearance)}>
        {label ?? t('edit')}
      </KoroSheetTrigger>
      <KoroSheetContent title={t('edit')}>
        <StudentProfileForm
          profile={profile}
          departments={departments}
          onSaved={() => setOpen(false)}
        />
      </KoroSheetContent>
    </KoroSheet>
  );
}
