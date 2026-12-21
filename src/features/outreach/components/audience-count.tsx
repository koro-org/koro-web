'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useId, useState } from 'react';

import { RetryAfterNote } from '@/components/forms/retry-after-note';
import { buttonVariants } from '@/components/ui/button';
import { sameDefinition } from '@/features/segments/definition';
import { useApiAction } from '@/lib/actions/use-api-action';
import { countAudience } from '@/lib/api/generated/endpoints/outreach/outreach';
import type { SegmentDefinitionDTO, SegmentDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { useKeyTranslator } from '@/lib/forms/use-api-form';

import { audienceEstimate, type EstimateText as Estimate, isClubMembers } from '../estimate';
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
  saved,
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
  saved?: Pick<SegmentDTO, 'definition' | 'count' | 'last_counted_at'>;
}) {
  const t = useTranslations('outreach.count');
  const { tk } = useKeyTranslator();
  const action = useApiAction();
  const waitId = useId();
  const [last, setLast] = useState<{ definition: SegmentDefinitionDTO; result: Estimate }>();
  const [attempt, setAttempt] = useState<SegmentDefinitionDTO>();
  // Sıraları farklı olsa da aynı ölçütler aynı tahmine aittir. Eski bir isteğin sonucu
  // veya alan hatası, istek sürerken değiştirilmiş bir seçime bağlanmaz.
  const stored = saved && sameDefinition(saved.definition, definition) ? saved : undefined;
  const measured = last && sameDefinition(last.definition, definition) ? last.result : undefined;
  const result = stored ? audienceEstimate(stored.count) : measured;
  const sameAttempt = attempt && sameDefinition(attempt, definition);
  const error = sameAttempt || action.errorKey === RATE_LIMITED ? action.errorKey : undefined;
  const run = async () => {
    if (action.blocked) return;
    setAttempt(definition);
    const count = async () => okData(await countAudience(orgId, { definition }));
    const outcome = await action.run(() => (floor ? floor.watch(definition, count) : count()));
    if (outcome.ok) {
      setLast({ definition, result: audienceEstimate(outcome.value) });
    }
  };
  if (variant === 'aside') {
    return (
      <SayimKarti
        empty={empty}
        pending={Boolean(sameAttempt && action.pending)}
        result={result}
        saved={Boolean(stored)}
        countedAt={stored?.last_counted_at}
        changed={!result && Boolean(saved || last)}
        tooSmall={Boolean(floor?.flagged && error && error !== RATE_LIMITED)}
        exhausted={error === RATE_LIMITED}
        errorText={error && error !== RATE_LIMITED && !floor?.flagged ? tk(error) : undefined}
        blocked={action.blocked}
        wait={<RetryAfterNote id={waitId} left={action.wait} />}
        waitId={action.wait > 0 ? waitId : undefined}
        onCount={() => void run()}
        actions={actions}
      />
    );
  }
  return (
    <div className="flex flex-col items-start gap-2 *:my-0">
      <button
        type="button"
        onClick={() => void run()}
        aria-disabled={action.blocked || undefined}
        aria-describedby={action.wait > 0 ? waitId : undefined}
        className={buttonVariants({ variant: 'outline' })}
      >
        {action.pending
          ? t('counting')
          : isClubMembers(definition, orgId)
            ? t('members')
            : t('count')}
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
      {error ? <p role="alert">{tk(error)}</p> : null}
    </div>
  );
}
