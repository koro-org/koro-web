'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import type { ReauthKind } from '@/features/security/reauth';
import {
  createTalentNeutralization,
  getTalentReport,
  liftTalentNeutralization,
  reverseTalentPointEvent,
} from '@/lib/api/generated/endpoints/talent/talent';
import type {
  TalentNeutralizationDTO,
  TalentReportDTO,
  TalentSignalDTO,
} from '@/lib/api/generated/model';
import {
  CreateTalentNeutralizationBody,
  LiftTalentNeutralizationBody,
  ReverseTalentPointEventBody,
} from '@/lib/api/generated/zod/talent/talent.zod';
import { okData } from '@/lib/api/http';

import { DateTime } from '../../components/date-time';
import { ToggleSection } from '../../components/toggle-section';
import { reversibleRows } from '../model';
import { type TalentReadContext, TalentRead } from './talent-read';
import { TalentWriteForm } from './talent-write';

/** Yazma metinlerinin kuralı sözleşmeden (≤ 500; BE-129). */
const NEUTRALIZE = CreateTalentNeutralizationBody.shape;
const LIFT = LiftTalentNeutralizationBody.shape;
const REVERSE = ReverseTalentPointEventBody.shape;

/**
 * Kişi bazlı talent raporu (`getTalentReport`; yalnız talent denetçisi, gerekçeli, denetlenir): bant, ham puan, kohort
 * yüzdeliği, kategori toplamları, defter (ters kayıtlar dahil) ve nötrlemeler. Ad/e-posta Go'dan hiç gelmez; öznenin
 * kimliği ve rapor yalnız bu bileşenin belleğinde. Eylemler (`k-flag · R`): denetçi nötrlemesi ekle/kaldır
 * (itiraz kalıcı, öğrencinin kendi tercihi yalnız öğrencinin ayarıyla kalkar: Go 409; düğme yalnız `admin` nötrlemede),
 * defter satırını ters kayıtla düzelt (asıl satır değişmez; bir kez). Her yazmadan sonra rapor aynı gerekçeyle yeniden
 * okunur.
 */
export function TalentSubjectReport({ reauth }: { reauth: ReauthKind }) {
  const t = useTranslations('admin.talent.report');
  return (
    <TalentRead<TalentReportDTO>
      id="admin-talent-report"
      title={t('title')}
      intro={t('intro')}
      submitLabel={t('submit')}
      subject
      read={async (input, headers) =>
        okData(await getTalentReport(input.userId ?? '', { headers }))
      }
    >
      {(report, context) => <ReportView report={report} context={context} reauth={reauth} />}
    </TalentRead>
  );
}

function ReportView({
  report: r,
  context,
  reauth,
}: {
  report: TalentReportDTO;
  context: TalentReadContext;
  reauth: ReauthKind;
}) {
  const t = useTranslations('admin.talent.report');
  const [notice, setNotice] = useState<string>();
  const done = async (key: 'neutralized' | 'lifted' | 'reversed') => {
    setNotice(t(`done.${key}`));
    await context.reload();
  };
  const activeAdmin = r.neutralizations.some((n) => n.active && n.reason === 'admin');
  const reversible = reversibleRows(r.signals);
  return (
    <div>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      <DescriptionList>
        <dt>{t('subject')}</dt>
        <dd>
          <code>{r.user_id}</code>
        </dd>
        <dt>{t('band')}</dt>
        <dd>{r.band}</dd>
        <dt>{t('score')}</dt>
        <dd>{r.score_cp ?? t('noRun')}</dd>
        <dt>{t('percentile')}</dt>
        <dd>{r.pct_final_bp ?? t('noRun')}</dd>
        <dt>{t('cohort')}</dt>
        <dd>{r.cohort ?? t('noRun')}</dd>
        <dt>{t('signalCount')}</dt>
        <dd>{r.n_signals ?? t('noRun')}</dd>
        <dt>{t('computedAt')}</dt>
        <dd>{r.computed_at ? <DateTime iso={r.computed_at} /> : t('noRun')}</dd>
        <dt>{t('configVersion')}</dt>
        <dd>{r.config_version ? <code>{r.config_version}</code> : t('noRun')}</dd>
        <dt>{t('collection')}</dt>
        <dd>{r.collection_enabled ? t('collectionOn') : t('collectionOff')}</dd>
        <dt>{t('rankingChoice')}</dt>
        <dd>{t(`rankingChoices.${r.activity_ranking_choice}`)}</dd>
        <dt>{t('generatedAt')}</dt>
        <dd>
          <DateTime iso={r.generated_at} />
        </dd>
      </DescriptionList>

      <h3>{t('categoriesTitle')}</h3>
      {r.categories.length === 0 ? <p>{t('none')}</p> : null}
      <CardList>
        {r.categories.map((c) => (
          <CardListItem key={c.category}>
            {t('categoryLine', { category: c.category, points: c.points_cp, signals: c.signals })}
          </CardListItem>
        ))}
      </CardList>

      <h3>{t('topTitle')}</h3>
      {r.top_contributors.length === 0 ? <p>{t('none')}</p> : null}
      <CardList>
        {r.top_contributors.map((c) => (
          <CardListItem key={c.signal_code}>
            <p>
              <code>{c.signal_code}</code> · {c.value_cp}
            </p>
          </CardListItem>
        ))}
      </CardList>

      <h3>{t('neutralizationsTitle')}</h3>
      {r.neutralizations.length === 0 ? <p>{t('none')}</p> : null}
      <CardList>
        {r.neutralizations.map((n) => (
          <CardListItem key={n.neutralization_id}>
            <Neutralization
              item={n}
              reauth={reauth}
              headers={context.headers}
              onLifted={() => done('lifted')}
            />
          </CardListItem>
        ))}
      </CardList>
      {activeAdmin ? null : (
        <ToggleSection label={t('neutralize.open')}>
          {(close) => (
            <TalentWriteForm
              id="admin-talent-neutralize"
              field="note"
              rule={NEUTRALIZE.note.unwrap()}
              required
              label={t('neutralize.note')}
              hint={t('neutralize.noteHint')}
              submitLabel={t('neutralize.submit')}
              reauth={reauth}
              headers={context.headers}
              run={async (body, headers) =>
                okData(await createTalentNeutralization(r.user_id, body, { headers }))
              }
              onCancel={close}
              onDone={async () => {
                close();
                await done('neutralized');
              }}
            />
          )}
        </ToggleSection>
      )}

      <h3>{t('ledgerTitle')}</h3>
      {r.signals.length === 0 ? <p>{t('none')}</p> : null}
      <CardList>
        {r.signals.map((s) => (
          <CardListItem key={s.point_event_id}>
            <LedgerRow
              row={s}
              reversible={reversible.has(s.point_event_id)}
              reauth={reauth}
              headers={context.headers}
              onReversed={() => done('reversed')}
            />
          </CardListItem>
        ))}
      </CardList>
    </div>
  );
}

function Neutralization({
  item: n,
  reauth,
  headers,
  onLifted,
}: {
  item: TalentNeutralizationDTO;
  reauth: ReauthKind;
  headers: Record<string, string>;
  onLifted: () => Promise<void>;
}) {
  const t = useTranslations('admin.talent.report');
  return (
    <>
      <p>
        {t(`reasons.${n.reason}`)} · {n.active ? t('active') : t('lifted')} ·{' '}
        <DateTime iso={n.created_at} />
        {n.lifted_at ? (
          <>
            {' – '}
            <DateTime iso={n.lifted_at} />
          </>
        ) : null}
        {n.dsr_id ? <> · {t('fromDsr')}</> : null}
      </p>
      {n.note ? <p>{n.note}</p> : null}
      {n.active && n.reason === 'admin' ? (
        <ToggleSection label={t('lift.open')}>
          {(close) => (
            <TalentWriteForm
              id={`admin-talent-lift-${n.neutralization_id}`}
              field="note"
              rule={LIFT.note.unwrap()}
              required={false}
              label={t('lift.note')}
              hint={t('lift.noteHint')}
              submitLabel={t('lift.submit')}
              reauth={reauth}
              headers={headers}
              run={async (body, h) =>
                okData(await liftTalentNeutralization(n.neutralization_id, body, { headers: h }))
              }
              onCancel={close}
              onDone={async () => {
                close();
                await onLifted();
              }}
            />
          )}
        </ToggleSection>
      ) : null}
    </>
  );
}

function LedgerRow({
  row: s,
  reversible,
  reauth,
  headers,
  onReversed,
}: {
  row: TalentSignalDTO;
  reversible: boolean;
  reauth: ReauthKind;
  headers: Record<string, string>;
  onReversed: () => Promise<void>;
}) {
  const t = useTranslations('admin.talent.report');
  return (
    <>
      <p>
        <DateTime iso={s.occurred_at} /> · <code>{s.signal_code}</code>
        {s.category ? <> ({s.category})</> : null} · {t('points', { points: s.points_cp })}
        {s.capped ? <> · {t('capped', { reason: s.cap_reason ?? '' })}</> : null}
        {s.reversal_of ? <> · {t('reversalRow')}</> : null} · <code>{s.reason_code}</code> ·{' '}
        {s.source_ref.type}
      </p>
      {reversible ? (
        <ToggleSection label={t('reverse.open')}>
          {(close) => (
            <TalentWriteForm
              id={`admin-talent-reverse-${s.point_event_id}`}
              field="reason"
              rule={REVERSE.reason.unwrap()}
              required
              label={t('reverse.reason')}
              hint={t('reverse.reasonHint')}
              submitLabel={t('reverse.submit')}
              reauth={reauth}
              headers={headers}
              run={async (body, h) =>
                okData(await reverseTalentPointEvent(s.point_event_id, body, { headers: h }))
              }
              onCancel={close}
              onDone={async () => {
                close();
                await onReversed();
              }}
            />
          )}
        </ToggleSection>
      ) : null}
    </>
  );
}
