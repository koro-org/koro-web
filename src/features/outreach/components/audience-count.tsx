'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { RetryAfterNote } from '@/components/forms/retry-after-note';
import { buttonVariants } from '@/components/ui/button';
import { useApiAction } from '@/lib/actions/use-api-action';
import { countAudience } from '@/lib/api/generated/endpoints/outreach/outreach';
import type { SegmentDefinitionDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { useKeyTranslator } from '@/lib/forms/use-api-form';

import { audienceEstimate, type EstimateText as Estimate } from '../estimate';
import { EstimateText } from './estimate-text';

/**
 * Kitle sayımı (`countAudience`; WEB-011): yalnız düğmeyle (her sayım org'un günlük sayım bütçesinden düşer, Go 429
 * `rate_limited`). Sonuç yalnız tahmindir: kimlik ya da örnek yok, 10'un altında sayı yok. Hata Go kodunun çevirisi
 * (ör. kapsam dışı kitle, askıdaki org).
 */
export function AudienceCount({
  orgId,
  definition,
}: {
  orgId: string;
  definition: SegmentDefinitionDTO;
}) {
  const t = useTranslations('outreach.count');
  const { tk } = useKeyTranslator();
  const action = useApiAction();
  const waitId = useId();
  const [result, setResult] = useState<Estimate>();
  const run = async () => {
    const outcome = await action.run(async () =>
      okData(await countAudience(orgId, { definition })),
    );
    if (outcome.ok) setResult(audienceEstimate(outcome.value));
  };
  return (
    <div>
      <button
        type="button"
        onClick={() => void run()}
        aria-disabled={action.blocked || undefined}
        aria-describedby={action.wait > 0 ? waitId : undefined}
        className={buttonVariants({ variant: 'outline' })}
      >
        {action.pending ? t('counting') : t('count')}
      </button>
      <RetryAfterNote id={waitId} left={action.wait} />
      <p>{t('hint')}</p>
      <p role="status">
        {result ? (
          <>
            {t('result')} <EstimateText estimate={result} />
          </>
        ) : null}
      </p>
      {action.errorKey ? <p role="alert">{tk(action.errorKey)}</p> : null}
    </div>
  );
}
