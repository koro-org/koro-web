'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useCallback, useRef, useState } from 'react';

import { ResultPanel } from '@/components/forms/result-panel';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { DescriptionList } from '@/components/ui/description-list';
import { Link, useRouter } from '@/i18n/navigation';
import { useApiAction } from '@/lib/actions/use-api-action';
import { adminUpdateIngestSource } from '@/lib/api/generated/endpoints/ingest/ingest';
import type { IngestSourceDetailDTO, IngestSourceDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { ADMIN_PATHS } from '@/lib/routes';

import { useEnumLabel } from '../../components/use-enum-label';
import {
  MATCH_PATCH,
  type MatchDecision,
  matchDecisions,
  matchEffects,
  publishesOnConfirm,
  queueTabHref,
  sourcePanelHref,
} from '../list';
import { usePausedText } from './source-detail';

type Asked = { source: IngestSourceDTO; decision: MatchDecision };
type Decided = { source: IngestSourceDetailDTO; decision: MatchDecision };

/**
 * Hesap–kulüp eşleme kararı (WEB-147; BE-223 `adminUpdateIngestSource` `club_verified`, pad): eşleme kuyruğu ve kaynak
 * yan paneli ortak. `ask` onay penceresini açar; pencere Go'nun o durumda ne yapacağını söyler (`matchEffects`;
 * etkinliklerin yayımlanması ve kuyruğa dönmesi BE-270), istek ancak onaydan sonra gider. Sonuç (`result`) Go'nun
 * döndürdüğü kaynağın durumundan yazılır. Onaylanan satır listeden düştüğü için odak sonuca, vazgeçince düğmeye gider.
 */
export function useMatchDecision(): {
  ask: (asked: Asked, opener: HTMLButtonElement) => void;
  result: ReactNode;
  dialog: ReactNode;
} {
  const router = useRouter();
  const [asked, setAsked] = useState<Asked>();
  const [decided, setDecided] = useState<Decided>();
  const opener = useRef<HTMLButtonElement>(null);
  const resultBox = useRef<HTMLDivElement>(null);
  const ask = useCallback((next: Asked, button: HTMLButtonElement) => {
    opener.current = button;
    setDecided(undefined);
    setAsked(next);
  }, []);
  return {
    ask,
    result: decided ? (
      <div ref={resultBox}>
        <MatchResult {...decided} />
      </div>
    ) : null,
    dialog: (
      <AlertDialog open={asked !== undefined} onOpenChange={(open) => !open && setAsked(undefined)}>
        {asked ? (
          <AlertDialogContent
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              (resultBox.current?.querySelector('h2') ?? opener.current)?.focus();
            }}
          >
            <MatchConfirm
              asked={asked}
              onDone={(source) => {
                setDecided({ source, decision: asked.decision });
                setAsked(undefined);
                router.refresh();
              }}
            />
          </AlertDialogContent>
        ) : null}
      </AlertDialog>
    ),
  };
}

function MatchConfirm({
  asked: { source, decision },
  onDone,
}: {
  asked: Asked;
  onDone: (source: IngestSourceDetailDTO) => void;
}) {
  const t = useTranslations('admin.ingest.matches');
  const { tk } = useKeyTranslator();
  const action = useApiAction();
  const idempotency = useIdempotencyKeeper();
  const submit = async () => {
    const body = MATCH_PATCH[decision];
    const done = await action.run(async () =>
      okData(
        await adminUpdateIngestSource(source.id, body, { headers: idempotency.headers(body) }),
      ),
    );
    if (done.ok) onDone(done.value);
  };
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>{t(`decisions.${decision}.title`)}</AlertDialogTitle>
        <AlertDialogDescription className="break-words">
          {[source.label, source.club_name].filter(Boolean).join(' · ')}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <ul className="m-0 flex list-disc flex-col gap-1 ps-5 text-sm">
        {matchEffects(source, decision).map((effect) => (
          <li key={effect}>{t(`effects.${effect}`)}</li>
        ))}
      </ul>
      {action.errorKey ? (
        <p role="alert" className="m-0 text-sm font-medium text-destructive">
          {tk(action.errorKey)}
        </p>
      ) : null}
      <AlertDialogFooter>
        <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
        <AlertDialogAction
          variant={decision === 'confirm' ? 'default' : 'destructive'}
          aria-disabled={action.blocked || undefined}
          onClick={(event) => {
            // Pencere istek bitene kadar açık kalır; hata içinde görünür.
            event.preventDefault();
            void submit();
          }}
        >
          {t(`decisions.${decision}.submit`)}
        </AlertDialogAction>
      </AlertDialogFooter>
    </>
  );
}

function MatchResult({ source, decision }: Decided) {
  const t = useTranslations('admin.ingest.matches');
  const pausedText = usePausedText();
  return (
    <ResultPanel title={t(`decisions.${decision}.done`)}>
      <p className="my-1 text-sm font-medium break-words">{source.label}</p>
      {decision !== 'confirm' ? (
        matchEffects(source, decision)
          .filter((effect) => effect !== 'stops')
          .map((effect) => (
            <p key={effect} className="my-1 text-sm">
              {t(`effects.${effect}`)}
            </p>
          ))
      ) : source.enabled ? (
        <p className="my-1 text-sm">
          {t('reading')}. {t('effects.publishes')}
        </p>
      ) : source.paused_reason ? (
        <p className="my-1 text-sm">
          {pausedText(source)}.{publishesOnConfirm(source) ? <> {t('effects.publishes')}</> : null}
        </p>
      ) : null}
      <p className="my-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <Link href={queueTabHref('pending_review', source.id)}>{t('eventsLink')}</Link>
        <Link href={sourcePanelHref(source.id)}>{t('sourceLink')}</Link>
      </p>
    </ResultPanel>
  );
}

/** Kararların düğmeleri; ekran okuyucu adı hesabı da söyler (`Onayla: Instagram @ornek`). */
export function MatchButtons({
  source,
  ask,
}: {
  source: IngestSourceDTO;
  ask: ReturnType<typeof useMatchDecision>['ask'];
}) {
  const t = useTranslations('admin.ingest.matches.decisions');
  return (
    <span className="inline-flex flex-wrap gap-2 xl:flex-nowrap">
      {matchDecisions(source).map((decision) => (
        <Button
          key={decision}
          variant={decision === 'confirm' ? 'default' : 'outline'}
          size="sm"
          onClick={(event) => ask({ source, decision }, event.currentTarget)}
        >
          {t(`${decision}.open`)}
          <span className="sr-only">: {source.label}</span>
        </Button>
      ))}
    </span>
  );
}

/** Kaynak yan panelinde kulüp eşlemesi: kulüp, onay durumu, nasıl bulunduğu, puan ve karar. */
export function SourceMatch({ source }: { source: IngestSourceDTO }) {
  const t = useTranslations('admin.ingest.matches');
  const label = useEnumLabel();
  const match = useMatchDecision();
  if (!source.club_id) return null;
  return (
    <section aria-labelledby="ingest-match-title">
      <h3 id="ingest-match-title" className="mt-0 mb-2 text-base">
        {t('section')}
      </h3>
      {match.result}
      <DescriptionList className="mt-0 mb-3">
        <div>
          <dt>{t('club')}</dt>
          <dd>
            <Link href={ADMIN_PATHS.org(source.club_id)}>
              {source.club_name ?? t('clubUnknown')}
            </Link>
          </dd>
        </div>
        <div>
          <dt>{t('status')}</dt>
          <dd>
            {source.club_verified
              ? t('verified')
              : t(source.club_match_refused ? 'refused' : 'unverified')}
          </dd>
        </div>
        {source.found_via ? (
          <div>
            <dt>{t('columns.foundVia')}</dt>
            <dd>{label('admin.ingest.matches.foundVia', source.found_via)}</dd>
          </div>
        ) : null}
        {source.club_match_score !== undefined ? (
          <div>
            <dt>{t('columns.score')}</dt>
            <dd className="tabular-nums">{source.club_match_score}</dd>
          </div>
        ) : null}
      </DescriptionList>
      <MatchButtons source={source} ask={match.ask} />
      {match.dialog}
    </section>
  );
}
