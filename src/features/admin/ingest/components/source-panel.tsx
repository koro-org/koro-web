'use client';

import { useTranslations } from 'next-intl';

import { useHydrated } from '@/components/forms/client-form';
import { DescriptionList } from '@/components/ui/description-list';
import { LinkRow } from '@/components/ui/link-row';
import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Link, useRouter } from '@/i18n/navigation';
import type { IngestSourceDetailDTO } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

import { DateTime } from '../../components/date-time';
import { isMatchReview, isOptedOut, lastProblem, queueTabHref, SOURCE_PARAM } from '../list';
import { SourceMatch } from './match-decision';
import {
  HealthBadge,
  LastProblem,
  RunNowButton,
  RunsBar,
  SourceSettings,
  useKindLabel,
  usePausedText,
} from './source-detail';

/**
 * Kaynağın yan paneli (07 §4.5 YP, §8.1 WEB-101): liste yerinde kalır, adres `?secili=<uuid>` (sunucu kaydı okur,
 * panel hidrasyondan sonra açılır; kapatınca seçim adresten düşer, liste süzgeci kalır). Başlıkta "Şimdi çek"; durum
 * çipi ve duraklatma nedeni; son sorun insan diliyle (ham kod katlanır ayrıntıda); son 20 çekim çubuğu; ayarlar
 * (açık/kapalı, sıklık; hesabı çıkmış kaynakta yerine açıklama, eşleme onayı bekleyende yok); kulüp kaynağında
 * kulüp eşlemesi ve kararı (`SourceMatch`, WEB-147); kaynağın kayıtlarına ve çekimlerine bağlantı.
 */
export function SourcePanel({
  source,
  closeHref,
}: {
  source: IngestSourceDetailDTO;
  /** Panel kapanınca gidilecek liste adresi (süzgeç korunur). */
  closeHref: { pathname: string; query: Record<string, string> };
}) {
  const t = useTranslations('admin.ingest');
  const pausedText = usePausedText();
  const kind = useKindLabel();
  const router = useRouter();
  const hydrated = useHydrated();
  const problem = lastProblem(source.runs);
  return (
    <Sheet
      open={hydrated}
      onOpenChange={(open) => {
        if (!open) router.replace(closeHref, { scroll: false });
      }}
    >
      <SheetContent className="sm:max-w-[480px]">
        <SheetHeader>
          <div className="flex flex-wrap items-center gap-2">
            <SheetTitle className="min-w-0 break-words">{source.label}</SheetTitle>
            <RunNowButton source={source} />
          </div>
          <p className="m-0 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <HealthBadge health={source.health} />
            {pausedText(source)}
          </p>
        </SheetHeader>
        <SheetBody className="flex flex-col gap-5 pb-6">
          {problem ? <LastProblem run={problem.run} /> : null}
          <section aria-labelledby="ingest-runs-title">
            <h3 id="ingest-runs-title" className="mt-0 mb-2 text-base">
              {t('detail.runs')}
            </h3>
            <RunsBar runs={source.runs} />
            <LinkRow className="mt-2 mb-0 text-sm">
              <Link
                href={{ pathname: ADMIN_PATHS.ingestRuns, query: { [SOURCE_PARAM]: source.id } }}
              >
                {t('detail.allRuns')}
              </Link>
            </LinkRow>
          </section>
          <DescriptionList className="m-0">
            <div>
              <dt>{t('detail.kind')}</dt>
              <dd>{kind(source.kind, source.adapter)}</dd>
            </div>
            <div>
              <dt>{t('detail.url')}</dt>
              <dd className="wrap-anywhere">{source.url}</dd>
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
            <div>
              <dt>{t('detail.monthCalls')}</dt>
              <dd className="tabular-nums">{source.month_calls}</dd>
            </div>
            <div>
              <dt>{t('detail.adapter')}</dt>
              <dd>
                <code>{source.adapter}</code>
              </dd>
            </div>
          </DescriptionList>
          {source.club_id ? <SourceMatch source={source} /> : null}
          {isOptedOut(source) ? (
            <p className="m-0 text-sm">
              {t('detail.optedOut')}{' '}
              <Link href={ADMIN_PATHS.ingestOptOuts}>{t('detail.optedOutLink')}</Link>
            </p>
          ) : isMatchReview(source) ? null : (
            <SourceSettings key={source.updated_at} source={source} />
          )}
          <LinkRow className="m-0 text-sm">
            <Link href={queueTabHref('pending_review', source.id)}>{t('detail.events')}</Link>
          </LinkRow>
        </SheetBody>
      </SheetContent>
    </Sheet>
  );
}
