'use client';

import { DownloadIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { RetryAfterNote } from '@/components/forms/retry-after-note';
import { buttonVariants } from '@/components/ui/button';
import { FieldError } from '@/components/ui/field';
import { useApiAction } from '@/lib/actions/use-api-action';
import { getExportPipelineItemsUrl } from '@/lib/api/generated/endpoints/pipeline/pipeline';
import type { ExportPipelineItemsParams } from '@/lib/api/generated/model';
import { downloadFile } from '@/lib/download';
import { withRateLimitMessage } from '@/lib/forms/problem-fields';
import { useKeyTranslator } from '@/lib/forms/use-api-form';

/** Sunucu adı vermezse (eski sunucu) indirilen dosyanın adı. */
export const EXPORT_FALLBACK_NAME = 'koro-izlenenler.csv';

/**
 * "Excel'e aktar (CSV)" (WEB-188; BE-287 `exportPipelineItems`): sayfadaki süzgeçlerle (sorumlu, sonraki adım, listede
 * aşama ve sıralama) şirketin izleme kayıtları CSV olarak iner; dosya adı sunucudan (`koro-izlenenler-YYYY-MM-DD.csv`). Not
 * metni dosyaya girmez (Go). 2000'den fazla kayıt → 422 `pipeline.export_too_large` ("süzgeci daraltın"); saatte 5
 * dışa aktarma sınırı → 429 (kibar ileti, `Retry-After` kadar düğme bekler). Toast yok: ileti düğmenin altında.
 */
export function PipelineExport({
  orgId,
  params,
}: {
  orgId: string;
  params: ExportPipelineItemsParams;
}) {
  const t = useTranslations('company.pipeline.export');
  const action = useApiAction();
  const { tk } = useKeyTranslator();
  const run = () =>
    void action.run(() =>
      withRateLimitMessage(
        'company.pipeline.export.rateLimited',
        downloadFile(getExportPipelineItemsUrl(orgId, params), EXPORT_FALLBACK_NAME),
      ),
    );
  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={run}
        aria-disabled={action.blocked || undefined}
        aria-describedby={action.wait > 0 ? 'takip-disa-aktar-bekle' : undefined}
        className={buttonVariants({ variant: 'secondary', size: 'sm' })}
      >
        <DownloadIcon aria-hidden="true" />
        {action.pending ? t('pending') : t('action')}
      </button>
      {action.errorKey ? <FieldError role="alert">{tk(action.errorKey)}</FieldError> : null}
      <RetryAfterNote id="takip-disa-aktar-bekle" left={action.wait} />
    </div>
  );
}
