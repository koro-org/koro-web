'use client';

import { EllipsisIcon, PlusIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';

import { OptOutForm } from './opt-out-form';
import { SocialImportForm } from './social-import-form';
import { CreateSourceForm, PilotSourcesForm } from './source-forms';

type UniversityOption = { value: string; label: string };

/**
 * Kaynaklar başlığının eylemleri (07 §4.3, §4.5): birincil "Kaynak ekle" yan panelde kısa form; `⋯` içinde "Pilot
 * üniversite ekle" (yerleşik resmî kaynaklar, idempotent), "CSV içe aktar" (sosyal hesaplar, WEB-147) ve "Hesabı
 * okumayı durdur" (çıkış, WEB-133) aynı biçimde yan panelde.
 */
export function SourceHeaderActions({
  universities,
}: {
  universities: readonly UniversityOption[];
}) {
  const t = useTranslations('admin.ingest.sources');
  const tImport = useTranslations('admin.ingest.import');
  const tOptOut = useTranslations('admin.ingest.optOut');
  const tUi = useTranslations('ui');
  const [open, setOpen] = useState<'create' | 'pilot' | 'import' | 'optOut' | null>(null);
  const titles = {
    create: t('create.title'),
    pilot: t('pilot.title'),
    import: tImport('title'),
    optOut: tOptOut('title'),
  };
  return (
    <>
      <Button onClick={() => setOpen('create')}>
        <PlusIcon aria-hidden="true" />
        {t('add')}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" aria-label={tUi('moreActions')}>
            <EllipsisIcon aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setOpen('pilot')}>{t('pilotMenu')}</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setOpen('import')}>{titles.import}</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setOpen('optOut')}>{titles.optOut}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Sheet open={open !== null} onOpenChange={(value) => !value && setOpen(null)}>
        <SheetContent className="sm:max-w-[480px]">
          <SheetHeader>
            <SheetTitle>{titles[open ?? 'create']}</SheetTitle>
          </SheetHeader>
          <SheetBody className="pb-6">
            {open === 'optOut' ? (
              <OptOutForm />
            ) : open === 'import' ? (
              <SocialImportForm universities={universities} />
            ) : open === 'pilot' ? (
              <PilotSourcesForm universities={universities} />
            ) : (
              <CreateSourceForm universities={universities} onDone={() => setOpen(null)} />
            )}
          </SheetBody>
        </SheetContent>
      </Sheet>
    </>
  );
}
