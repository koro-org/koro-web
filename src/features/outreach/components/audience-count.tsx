'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useId, useState } from 'react';

import { RetryAfterNote } from '@/components/forms/retry-after-note';
import { buttonVariants } from '@/components/ui/button';
import { useApiAction } from '@/lib/actions/use-api-action';
import { countAudience } from '@/lib/api/generated/endpoints/outreach/outreach';
import type { SegmentDefinitionDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { useKeyTranslator } from '@/lib/forms/use-api-form';

import { audienceEstimate, type EstimateText as Estimate } from '../estimate';
import type { ValueFloor } from '../use-value-floor';
import { EstimateText } from './estimate-text';
import { RATE_LIMITED, SayimKarti } from './sayim-karti';

/**
 * Kitle sayımı (`countAudience`; WEB-011): yalnız düğmeyle (her sayım org'un günlük sayım bütçesinden düşer, Go 429
 * `rate_limited`). Sonuç yalnız tahmindir: kimlik ya da örnek yok, 10'un altında sayı yok; sayı yuvarlanmış ve tanıma
 * bağlı sabit bir sapmalıdır (BE-203), "yaklaşık" yazılır. Hata Go kodunun çevirisi (ör. kapsam dışı kitle, askıdaki
 * org); alt sınır reddinde (`outreach.audience_value_too_small`) `floor` verildiyse ilgili seçim işaretlenir, sayı yok.
 */
export function AudienceCount({
  orgId,
  definition,
  floor,
  variant = 'inline',
  actions,
  empty = false,
}: {
  orgId: string;
  definition: SegmentDefinitionDTO;
  floor?: ValueFloor;
  /** `aside`: kitle düzenleyicisinin yapışkan "Tahmini kitle" kartı (WEB-113 prototip `p2-sayim`). */
  variant?: 'inline' | 'aside';
  /** Yan kartta sayımın yanındaki form eylemi ("Kitle oluştur"). */
  actions?: ReactNode;
  /** Hiç ölçüt seçilmedi: sayılmaz ("En az bir ölçüt seç."). */
  empty?: boolean;
}) {
  const t = useTranslations('outreach.count');
  const { tk } = useKeyTranslator();
  const action = useApiAction();
  const waitId = useId();
  const [result, setResult] = useState<Estimate>();
  const [countedFor, setCountedFor] = useState<string>();
  const key = JSON.stringify(definition);
  const run = async () => {
    const count = async () => okData(await countAudience(orgId, { definition }));
    const outcome = await action.run(() => (floor ? floor.watch(definition, count) : count()));
    if (outcome.ok) {
      setResult(audienceEstimate(outcome.value));
      setCountedFor(key);
    }
  };
  if (variant === 'aside') {
    return (
      <SayimKarti
        empty={empty}
        pending={action.pending}
        result={countedFor === key ? result : undefined}
        unchanged={countedFor === key && result !== undefined}
        tooSmall={Boolean(floor?.flagged && action.errorKey)}
        exhausted={action.errorKey === RATE_LIMITED}
        errorText={
          action.errorKey && action.errorKey !== RATE_LIMITED && !floor?.flagged
            ? tk(action.errorKey)
            : undefined
        }
        blocked={action.blocked}
        wait={<RetryAfterNote id={waitId} left={action.wait} />}
        waitId={action.wait > 0 ? waitId : undefined}
        onCount={() => void run()}
        actions={actions}
      />
    );
  }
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
      <p>{t('noise')}</p>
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
