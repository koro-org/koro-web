'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { CheckboxField, SubmitButton, TextField } from '@/components/forms/fields';
import { useMfaStepUp, useStepUpGuard } from '@/components/forms/step-up';
import { useTermsGate } from '@/components/forms/terms-retry';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { useRouter } from '@/i18n/navigation';
import {
  adminRunIngestSource,
  adminUpdateIngestSource,
} from '@/lib/api/generated/endpoints/ingest/ingest';
import type { IngestRunDTO, IngestSourceDTO } from '@/lib/api/generated/model';
import { AdminUpdateIngestSourceBody } from '@/lib/api/generated/zod/ingest/ingest.zod';
import { okData } from '@/lib/api/http';
import { problemMessageKey } from '@/lib/api/problems';
import { useApiForm, useKeyTranslator } from '@/lib/forms/use-api-form';
import { IDEMPOTENCY_HEADER, newIdempotencyKey, useIdempotencyKeeper } from '@/lib/idempotency';
import { cn } from '@/lib/utils';

import { useEnumLabel } from '../../components/use-enum-label';
import { type Health, HEALTH_VARIANT, isFailedOutcome, type RunProblem, runProblem } from '../list';

/** 4 durumlu çip (07 Ç-10): metin durumu söyler, renk destek. Bilinmeyen değer nötr rozet ve ham değer. */
export function HealthBadge({ health }: { health: string }) {
  const label = useEnumLabel();
  const variant = HEALTH_VARIANT[health as Health] ?? 'secondary';
  return <Badge variant={variant}>{label('admin.ingest.health', health)}</Badge>;
}

/**
 * Kaynak türünün adı; sözleşmeye yeni tür gelirse (ör. Instagram, BE-221/222) genel "Kaynak" adı, kırılma yok. Linktree
 * sayfası Go'da etkinlik kaynağıdır ama yalnız hesap bulmak için bir kez okunur: kendi adı var (BE-223).
 */
export function useKindLabel() {
  const { tk, has } = useKeyTranslator();
  return (kind: string, adapter?: string) => {
    const key = `admin.ingest.kinds.${adapter === 'linktree' ? adapter : kind}`;
    return has(key) ? tk(key) : tk('admin.ingest.kindUnknown');
  };
}

/**
 * Kaynağın duraklatma nedeni (`Duraklatıldı: …`). Duran Linktree sayfasının `robots` nedeni robots.txt değildir:
 * Linktree okuması ayarla kapalıdır (BE-273).
 */
export function usePausedText() {
  const t = useTranslations('admin.ingest.detail');
  const label = useEnumLabel();
  return ({ adapter, paused_reason }: Pick<IngestSourceDTO, 'adapter' | 'paused_reason'>) => {
    if (!paused_reason) return undefined;
    const reason =
      adapter === 'linktree' && paused_reason === 'robots' ? 'linktree_off' : paused_reason;
    return t('pausedBecause', { reason: label('admin.ingest.pausedReasons', reason) });
  };
}

/** Çekim sorununun insan dili (`runProblem`); ham kod çağıranın katlanır ayrıntısında. */
export function useProblemText() {
  const t = useTranslations('admin.ingest.problems');
  return (problem: RunProblem) =>
    'status' in problem ? t(problem.key, { status: problem.status ?? '' }) : t(problem.key);
}

/**
 * Kaynak eylemleri (Şimdi çek, Duraklat/Sürdür; satır `⋯` menüsü ve yan panel ortak). Go `authz.mfa_required` →
 * oturum doğrulanıp bir kez yinelenir, koşul kapısı aynı; sonuç toast, ardından sayfa verisi yenilenir.
 */
export function useSourceActions() {
  const t = useTranslations('admin.ingest.sources');
  const router = useRouter();
  const stepUp = useMfaStepUp();
  const termsGate = useTermsGate();
  const { tk, has, audience } = useKeyTranslator();
  const act = async (
    source: Pick<IngestSourceDTO, 'label'>,
    done: 'queued' | 'paused' | 'resumed',
    call: () => Promise<unknown>,
  ) => {
    try {
      await termsGate(() => stepUp(call));
      toast.success(t(done, { label: source.label }));
      router.refresh();
    } catch (error) {
      toast.error(t('failed', { label: source.label }), {
        description: tk(problemMessageKey(error, has, audience)),
      });
    }
  };
  return {
    runNow: (source: Pick<IngestSourceDTO, 'id' | 'label'>) =>
      act(source, 'queued', async () => okData(await adminRunIngestSource(source.id))),
    setEnabled: (source: Pick<IngestSourceDTO, 'id' | 'label'>, enabled: boolean) => {
      const body = { enabled };
      const headers = { [IDEMPOTENCY_HEADER]: newIdempotencyKey() };
      return act(source, enabled ? 'resumed' : 'paused', async () =>
        okData(await adminUpdateIngestSource(source.id, body, { headers })),
      );
    },
  };
}

/** Yan panel başlığındaki "Şimdi çek" (07 §4.5 birincil eylem); duraklatılmış kaynakta yok (Go 409). */
export function RunNowButton({
  source,
}: {
  source: Pick<IngestSourceDTO, 'id' | 'label' | 'enabled'>;
}) {
  const t = useTranslations('admin.ingest');
  const actions = useSourceActions();
  const [busy, setBusy] = useState(false);
  if (!source.enabled) return null;
  return (
    <Button
      size="sm"
      aria-disabled={busy || undefined}
      onClick={async () => {
        if (busy) return;
        setBusy(true);
        await actions.runNow(source);
        setBusy(false);
      }}
    >
      {t('detail.run.submit')}
    </Button>
  );
}

/**
 * Son çekimler çubuğu (en yeni sağda; Go `runs` en yeni önce): her çekim bir işaret, başarısız kırmızı, değişmemiş
 * gri. Her işaretin adı "zaman: sonuç"; altında çekimlerin satırları (zaman · sonuç · sayılar).
 */
export function RunsBar({ runs }: { runs: readonly IngestRunDTO[] }) {
  const t = useTranslations('admin.ingest');
  const label = useEnumLabel();
  const format = useFormatter();
  if (runs.length === 0)
    return <p className="m-0 text-sm text-muted-foreground">{t('detail.runsEmpty')}</p>;
  const oldestFirst = [...runs].reverse();
  return (
    <ol className="m-0 flex list-none flex-wrap gap-1 p-0" aria-label={t('detail.runs')}>
      {oldestFirst.map((run) => {
        const text = t('detail.runMark', {
          time: format.dateTime(new Date(run.started_at), {
            dateStyle: 'medium',
            timeStyle: 'short',
          }),
          outcome: label('admin.ingest.outcomes', run.outcome),
        });
        return (
          <li key={run.id} title={text}>
            <span
              aria-hidden="true"
              className={cn(
                'block h-6 w-2.5 rounded-sm',
                isFailedOutcome(run.outcome)
                  ? 'bg-destructive'
                  : run.outcome === 'ok'
                    ? 'bg-success'
                    : 'bg-muted-foreground/40',
              )}
            />
            <span className="sr-only">{text}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** Son sorun (en yeni çekim başarısızsa): insan diliyle; HTTP durumu ve ham hata kodu katlanır ayrıntıda. */
export function LastProblem({ run }: { run: IngestRunDTO }) {
  const t = useTranslations('admin.ingest.detail');
  const text = useProblemText();
  const problem = runProblem(run);
  if (!problem) return null;
  return (
    <div className="rounded-lg border border-destructive/40 p-3 text-sm">
      <p className="m-0 font-semibold">
        {t('lastProblem')}: {text(problem)}
      </p>
      {run.error_code || run.http_status ? (
        <details className="mt-1">
          <summary className="cursor-pointer text-muted-foreground">{t('details')}</summary>
          <dl className="m-0 mt-1 grid grid-cols-[auto_1fr] gap-x-3 text-xs">
            {run.http_status ? (
              <>
                <dt>{t('httpStatus')}</dt>
                <dd className="m-0 tabular-nums">{run.http_status}</dd>
              </>
            ) : null}
            {run.error_code ? (
              <>
                <dt>{t('errorCode')}</dt>
                <dd className="m-0">
                  <code className="break-all">{run.error_code}</code>
                </dd>
              </>
            ) : null}
          </dl>
        </details>
      ) : null}
    </div>
  );
}

const U = AdminUpdateIngestSourceBody.shape;
const settingsSchema = z.object({
  enabled: z.boolean(),
  interval_hours: z.coerce.number().pipe(U.interval_hours.unwrap()),
});

/**
 * Ayarlar (`adminUpdateIngestSource`; pad): açmak duraklatmayı (hata, robots, sahiplenme) temizler ve kaynağı hemen
 * vadeye alır; kapatmak `paused_reason=admin` yazar. Sıklık 1–720 saat. Tek seferlik kaynakta (`interval_hours=0`,
 * site haritası çocuğu) sıklık alanı yok.
 */
export function SourceSettings({
  source,
}: {
  source: Pick<IngestSourceDTO, 'id' | 'enabled' | 'interval_hours'>;
}) {
  const t = useTranslations('admin.ingest.detail.settings');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const [saved, setSaved] = useState(false);
  const recurring = source.interval_hours > 0;
  const form = useApiForm(settingsSchema, {
    enabled: source.enabled,
    interval_hours: recurring ? source.interval_hours : 1,
  });
  return (
    <section aria-labelledby="ingest-settings-title">
      <h3 id="ingest-settings-title" className="mt-0 mb-2 text-base">
        {t('title')}
      </h3>
      <p role="status" className="m-0 text-sm font-medium text-success">
        {saved ? t('saved') : null}
      </p>
      <ApiForm
        id="ingest-settings"
        form={form}
        labels={{ enabled: t('enabled'), interval_hours: t('interval') }}
        submit={(values) =>
          guard(async () => {
            setSaved(false);
            const body = recurring ? values : { enabled: values.enabled };
            return okData(
              await adminUpdateIngestSource(source.id, body, {
                headers: idempotency.headers(body),
              }),
            );
          })
        }
        onSuccess={() => {
          idempotency.reset();
          setSaved(true);
          router.refresh();
        }}
      >
        <CheckboxField name="enabled" hint={t('enabledHint')} />
        {recurring ? (
          <TextField
            name="interval_hours"
            type="number"
            inputMode="numeric"
            hint={t('intervalHint')}
            required
          />
        ) : null}
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
    </section>
  );
}
