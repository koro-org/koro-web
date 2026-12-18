'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { FileField, SelectField, SubmitButton } from '@/components/forms/fields';
import { ResultPanel } from '@/components/forms/result-panel';
import { useStepUpGuard } from '@/components/forms/step-up';
import { Button } from '@/components/ui/button';
import { LinkRow } from '@/components/ui/link-row';
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { CSV_ACCEPT, csvFile } from '@/features/files/csv';
import { Link, useRouter } from '@/i18n/navigation';
import { adminImportSocialSources } from '@/lib/api/generated/endpoints/ingest/ingest';
import type { BulkSocialResultDTO } from '@/lib/api/generated/model';
import { AdminImportSocialSourcesBody } from '@/lib/api/generated/zod/ingest/ingest.zod';
import { okData } from '@/lib/api/http';
import { FormMessageError } from '@/lib/forms/problem-fields';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { ADMIN_PATHS } from '@/lib/routes';

import { useEnumLabel } from '../../components/use-enum-label';

type UniversityOption = { value: string; label: string };

const schema = z.object({
  university_id: AdminImportSocialSourcesBody.shape.university_id,
  csv: csvFile,
});

/**
 * Bir üniversitenin kulüp hesaplarını CSV'den ekler (`adminImportSocialSources`, pad; WEB-147, BE-223). Dosya
 * yüklenmez, metni gövdede gider; satırları Go eşler. Adla eşleşen hesap doğrulanmamıştır, eşleme kuyruğuna düşer.
 * Dosyanın kendisi okunamazsa Go 422 `body.csv` (ileti dosya alanında); satır sorunları sonuçta satır ve sütunuyla
 * listelenir, ötekiler yine eklenir. UTF-8 olmayan dosyada kulüp adları bozulacağından istek hiç gitmez.
 */
export function SocialImportForm({ universities }: { universities: readonly UniversityOption[] }) {
  const t = useTranslations('admin.ingest.import');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const [result, setResult] = useState<BulkSocialResultDTO>();
  const form = useApiForm(schema, { university_id: '' });
  return (
    <>
      <p className="mt-0 mb-4 text-sm text-muted-foreground">{t('intro')}</p>
      {result ? <ImportResult result={result} /> : null}
      <ApiForm
        id="ingest-import"
        form={form}
        labels={{ university_id: t('university'), csv: t('file') }}
        invalidMessages={{ csv: 'admin.ingest.import.invalid' }}
        submit={async ({ university_id, csv: file }) => {
          setResult(undefined);
          const csv = await file.text();
          if (csv.includes('\uFFFD')) throw new FormMessageError('admin.ingest.import.encoding');
          const body = { university_id, csv };
          return guard(async () =>
            okData(await adminImportSocialSources(body, { headers: idempotency.headers(body) })),
          );
        }}
        onSuccess={(done) => {
          idempotency.reset();
          form.reset();
          setResult(done);
          router.refresh();
        }}
      >
        <SelectField name="university_id" empty={t('choose')} options={universities} required />
        <FileField name="csv" accept={CSV_ACCEPT} hint={t('fileHint')} required />
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
    </>
  );
}

function ImportResult({ result }: { result: BulkSocialResultDTO }) {
  const t = useTranslations('admin.ingest.import');
  const label = useEnumLabel();
  const skipped = result.rows.filter((row) => row.status === 'skipped');
  return (
    <ResultPanel title={t('result', { count: result.created })}>
      <p className="my-1 text-sm">
        {t('counts', { existing: result.existing, skipped: result.skipped })}
      </p>
      {skipped.length > 0 ? (
        <>
          <h3 className="mt-3 mb-1 text-sm">{t('skipped')}</h3>
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
            {skipped.map((row) => (
              <li key={row.index} className="break-words">
                {[row.line ? t('line', { line: row.line }) : null, row.column, row.handle]
                  .filter(Boolean)
                  .join(' · ')}
                {row.reason ? `: ${label('admin.ingest.import.reasons', row.reason)}` : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <LinkRow className="my-1 text-sm">
        <Link href={ADMIN_PATHS.ingestMatches}>{t('matchesLink')}</Link>
      </LinkRow>
    </ResultPanel>
  );
}

/** Eşleme sayfasının başlık eylemi: aynı form yan panelde (Kaynaklar'ın `⋯` menüsündekiyle aynı). */
export function SocialImportAction({
  universities,
}: {
  universities: readonly UniversityOption[];
}) {
  const t = useTranslations('admin.ingest.import');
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
          <SocialImportForm universities={universities} />
        </SheetBody>
      </SheetContent>
    </Sheet>
  );
}
