'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { ApiForm } from '@/components/forms/api-form';
import { CheckboxField, SubmitButton, TextField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useRouter } from '@/i18n/navigation';
import {
  adminRunIngestSource,
  adminUpdateIngestSource,
} from '@/lib/api/generated/endpoints/ingest/ingest';
import type { IngestRunDTO, IngestSourceDetailDTO } from '@/lib/api/generated/model';
import { AdminUpdateIngestSourceBody } from '@/lib/api/generated/zod/ingest/ingest.zod';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

import { DateTime } from '../../components/date-time';
import { useEnumLabel } from '../../components/use-enum-label';
import { SourceBadges } from './source-badges';

/** Kaynağın bilgileri ve durumu (rozetler, son getirme/başarı, sıradaki koşu, son HTTP durumu, son getiri). */
export function SourceSummary({ source }: { source: IngestSourceDetailDTO }) {
  const t = useTranslations('admin.ingest');
  return (
    <SectionCard aria-labelledby="ingest-source-summary">
      <h2 id="ingest-source-summary">{t('detail.summary')}</h2>
      <SourceBadges source={source} />
      <DescriptionList className="mt-3">
        <div>
          <dt>{t('detail.kind')}</dt>
          <dd>{t(`kinds.${source.kind}`)}</dd>
        </div>
        <div>
          <dt>{t('detail.adapter')}</dt>
          <dd>
            <code>{source.adapter}</code>
          </dd>
        </div>
        <div>
          <dt>{t('detail.url')}</dt>
          <dd className="break-all">{source.url}</dd>
        </div>
        <div>
          <dt>{t('detail.interval')}</dt>
          <dd>
            {source.interval_hours > 0
              ? t('detail.hours', { count: source.interval_hours })
              : t('detail.once')}
          </dd>
        </div>
        {source.next_run_at ? (
          <div>
            <dt>{t('detail.nextRun')}</dt>
            <dd>
              <DateTime iso={source.next_run_at} />
            </dd>
          </div>
        ) : null}
        {source.last_fetched_at ? (
          <div>
            <dt>{t('detail.lastFetched')}</dt>
            <dd>
              <DateTime iso={source.last_fetched_at} />
              {source.last_status ? ` · HTTP ${source.last_status}` : null}
            </dd>
          </div>
        ) : null}
        {source.last_ok_at ? (
          <div>
            <dt>{t('detail.lastOk')}</dt>
            <dd>
              <DateTime iso={source.last_ok_at} />
              {source.last_yield !== undefined
                ? ` · ${t('detail.yield', { count: source.last_yield })}`
                : null}
            </dd>
          </div>
        ) : null}
      </DescriptionList>
    </SectionCard>
  );
}

const U = AdminUpdateIngestSourceBody.shape;
const settingsSchema = z.object({
  enabled: z.boolean(),
  interval_hours: z.coerce.number().pipe(U.interval_hours.unwrap()),
});

/**
 * Ayarlar (`adminUpdateIngestSource`; pad): açmak duraklatmayı (hata, robots, sahiplenme) temizler ve kaynağı hemen
 * vadeye alır; kapatmak `paused_reason=admin` yazar. Aralık 1–720 saat. Tek seferlik kaynakta (`interval_hours=0`,
 * site haritası çocuğu) aralık alanı yok.
 */
export function SourceSettings({ source }: { source: IngestSourceDetailDTO }) {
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
    <SectionCard aria-labelledby="ingest-settings-title">
      <h2 id="ingest-settings-title">{t('title')}</h2>
      <p role="status" className="text-sm font-medium text-success">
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
    </SectionCard>
  );
}

/**
 * Şimdi çalıştır (`adminRunIngestSource`, 202): bir sonraki dakikalık turda robots.txt ve host aralığına uyarak
 * getirilir. Kapalı kaynakta Go `ingest.invalid_state` döndürür; düğme yalnız açık kaynakta.
 */
export function RunSourceNow({ source }: { source: IngestSourceDetailDTO }) {
  const t = useTranslations('admin.ingest.detail.run');
  const router = useRouter();
  const [queued, setQueued] = useState(false);
  if (!source.enabled) return <p className="text-sm text-muted-foreground">{t('disabled')}</p>;
  return (
    <div className="mb-6 flex flex-col gap-2">
      <ActionButton
        run={async () => okData(await adminRunIngestSource(source.id))}
        onDone={() => {
          setQueued(true);
          router.refresh();
        }}
      >
        {t('submit')}
      </ActionButton>
      <p role="status" className="m-0 text-sm text-muted-foreground">
        {queued ? t('queued') : t('hint')}
      </p>
    </div>
  );
}

/** Son 20 koşu (Go `runs`, en yeni önce): sonuç, HTTP durumu, bulunan/yeni/güncellenen/reddedilen, jeton sayıları. */
export function SourceRuns({ runs }: { runs: readonly IngestRunDTO[] }) {
  const t = useTranslations('admin.ingest.detail.runs');
  const label = useEnumLabel();
  return (
    <section aria-labelledby="ingest-runs-title" className="mb-6">
      <h2 id="ingest-runs-title">{t('title')}</h2>
      {runs.length === 0 ? (
        <p>{t('empty')}</p>
      ) : (
        <Table>
          <caption className="sr-only">{t('title')}</caption>
          <TableHead>
            <tr>
              <TableHeader scope="col">{t('startedAt')}</TableHeader>
              <TableHeader scope="col">{t('outcome')}</TableHeader>
              <TableHeader scope="col">{t('counts')}</TableHeader>
              <TableHeader scope="col">{t('tokens')}</TableHeader>
            </tr>
          </TableHead>
          <TableBody>
            {runs.map((r) => (
              <TableRow key={r.id}>
                <TableCell label={t('startedAt')}>
                  <DateTime iso={r.started_at} />
                </TableCell>
                <TableCell label={t('outcome')}>
                  {label('admin.ingest.outcomes', r.outcome)}
                  {r.http_status ? ` · HTTP ${r.http_status}` : null}
                  {r.error_code ? (
                    <>
                      {' · '}
                      <code className="break-all">{r.error_code}</code>
                    </>
                  ) : null}
                </TableCell>
                <TableCell label={t('counts')}>
                  {t('countsValue', {
                    found: r.found,
                    created: r.created,
                    updated: r.updated,
                    rejected: r.rejected,
                  })}
                </TableCell>
                <TableCell label={t('tokens')}>
                  {t('tokensValue', { input: r.input_tokens, output: r.output_tokens })}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  );
}
