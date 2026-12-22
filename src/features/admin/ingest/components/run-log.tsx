'use client';

import { ChevronRightIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { LoadMore } from '@/components/load-more';
import { dayKey } from '@/components/koro/dates';
import { Badge } from '@/components/ui/badge';
import { Link } from '@/i18n/navigation';
import { adminListIngestRuns } from '@/lib/api/generated/endpoints/ingest/ingest';
import type {
  AdminIngestRunDTO,
  AdminIngestRunList,
  AdminListIngestRunsParams,
} from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';

import { useEnumLabel } from '../../components/use-enum-label';
import { ADMIN_PAGE_SIZE } from '../../list';
import { isFailedOutcome, runProblem, sourcePanelHref, TURKEY_TIME_ZONE } from '../list';
import { useProblemText } from './source-detail';

/** Gün başlığı altında gruplar (Türkiye günü; liste en yeni önce geldiği için gruplar da öyle). */
function byDay(runs: readonly AdminIngestRunDTO[]) {
  const groups: { day: string; runs: AdminIngestRunDTO[] }[] = [];
  for (const run of runs) {
    const day = dayKey(run.started_at, TURKEY_TIME_ZONE);
    const last = groups.at(-1);
    if (last?.day === day) last.runs.push(run);
    else groups.push({ day, runs: [run] });
  }
  return groups;
}

/**
 * Çekim kaydı (07 §4.9 KL; BE-231 `adminListIngestRuns`): gün başlıklarıyla tek çizgi "zaman · kaynak · sonuç · neye";
 * salt okunur. Başarısız çekimde sonuç insan diliyle (`runProblem`); satır yerinde açılır (`<details>`): HTTP durumu,
 * süre, boyut, jeton, ham hata kodu, çekim no. Devamı imleçli (imleç adreste değil).
 */
export function RunLog({
  params,
  first,
  empty,
}: {
  params: AdminListIngestRunsParams;
  first: AdminIngestRunList;
  empty: ReactNode;
}) {
  const pages = useCursorPages<AdminIngestRunDTO>(first, (cursor) =>
    adminListIngestRuns({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
  );
  const format = useFormatter();
  if (pages.items.length === 0) {
    return (
      <p className="rounded-xl border bg-card px-4 py-6 text-center text-muted-foreground">
        {empty}
      </p>
    );
  }
  return (
    <>
      {byDay(pages.items).map((group) => (
        <section key={group.day} aria-labelledby={`runs-day-${group.day}`} className="mb-4">
          <h2
            id={`runs-day-${group.day}`}
            className="mt-0 mb-2 text-sm font-semibold text-muted-foreground"
          >
            {format.dateTime(new Date(`${group.day}T12:00:00+03:00`), {
              dateStyle: 'full',
              timeZone: TURKEY_TIME_ZONE,
            })}
          </h2>
          <ol className="m-0 list-none divide-y rounded-xl border bg-card p-0 text-sm">
            {group.runs.map((run) => (
              <li key={run.id}>
                <RunLine run={run} />
              </li>
            ))}
          </ol>
        </section>
      ))}
      <LoadMore pages={pages} />
    </>
  );
}

function RunLine({ run }: { run: AdminIngestRunDTO }) {
  const t = useTranslations('admin.ingest.runs');
  const label = useEnumLabel();
  const format = useFormatter();
  const problemText = useProblemText();
  const failed = isFailedOutcome(run.outcome);
  const problem = runProblem(run);
  const started = new Date(run.started_at);
  const seconds = Math.max(0, Math.round((Date.parse(run.finished_at) - started.getTime()) / 1000));
  return (
    <details className="group">
      <summary className="flex min-w-0 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 [&::-webkit-details-marker]:hidden">
        <time
          dateTime={run.started_at}
          className="w-12 shrink-0 text-muted-foreground tabular-nums"
        >
          {format.dateTime(started, { timeStyle: 'short', timeZone: TURKEY_TIME_ZONE })}
        </time>
        <span className="min-w-0 font-medium break-words">{run.source.label}</span>
        <Badge variant={failed ? 'destructive' : run.outcome === 'ok' ? 'success' : 'secondary'}>
          {failed && problem ? problemText(problem) : label('admin.ingest.outcomes', run.outcome)}
        </Badge>
        {run.outcome === 'ok' ? (
          <span className="text-muted-foreground tabular-nums">
            {t('counts', { found: run.found, created: run.created, rejected: run.rejected })}
          </span>
        ) : null}
        <ChevronRightIcon
          aria-hidden="true"
          className="ms-auto size-4 text-muted-foreground transition-transform group-open:rotate-90"
        />
      </summary>
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 px-4 pb-3 text-xs">
        <dt className="text-muted-foreground">{t('problem')}</dt>
        <dd className="m-0">
          {problem ? problemText(problem) : label('admin.ingest.outcomes', run.outcome)}
        </dd>
        {run.http_status ? (
          <>
            <dt className="text-muted-foreground">{t('httpStatus')}</dt>
            <dd className="m-0 tabular-nums">{run.http_status}</dd>
          </>
        ) : null}
        <dt className="text-muted-foreground">{t('duration')}</dt>
        <dd className="m-0">{t('durationValue', { seconds })}</dd>
        <dt className="text-muted-foreground">{t('bytes')}</dt>
        <dd className="m-0">{t('bytesValue', { kb: Math.ceil(run.bytes / 1024) })}</dd>
        <dt className="text-muted-foreground">{t('updated')}</dt>
        <dd className="m-0 tabular-nums">{run.updated}</dd>
        <dt className="text-muted-foreground">{t('tokens')}</dt>
        <dd className="m-0">
          {t('tokensValue', { input: run.input_tokens, output: run.output_tokens })}
        </dd>
        {run.error_code ? (
          <>
            <dt className="text-muted-foreground">{t('errorCode')}</dt>
            <dd className="m-0">
              <code className="wrap-anywhere">{run.error_code}</code>
            </dd>
          </>
        ) : null}
        <dt className="text-muted-foreground">{t('runId')}</dt>
        <dd className="m-0">
          <code className="wrap-anywhere">{run.id}</code>
        </dd>
        <dt className="text-muted-foreground">{t('source')}</dt>
        <dd className="m-0 wrap-anywhere">
          <Link href={sourcePanelHref(run.source.id)}>{run.source.host}</Link>
        </dd>
      </dl>
    </details>
  );
}
