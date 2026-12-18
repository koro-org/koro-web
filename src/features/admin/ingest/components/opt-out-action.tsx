'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';

import { OptOutForm } from './opt-out-form';

/** Çıkışlar sayfasının başlık eylemi: `OptOutForm` yan panelde (Kaynaklar'ın `⋯` menüsündekiyle aynı form). */
export function OptOutAction() {
  const t = useTranslations('admin.ingest.optOut');
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button>{t('title')}</Button>
      </SheetTrigger>
      <SheetContent className="sm:max-w-[480px]">
        <SheetHeader>
          <SheetTitle>{t('title')}</SheetTitle>
        </SheetHeader>
        <SheetBody className="pb-6">
          <OptOutForm />
        </SheetBody>
      </SheetContent>
    </Sheet>
  );
}
