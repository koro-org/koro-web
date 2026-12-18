'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ApiForm } from '@/components/forms/api-form';
import { CheckboxField, SubmitButton, TextAreaField, TextField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { AcknowledgeGate } from '@/features/company/components/acknowledge-gate';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import {
  createTalentConfigVersion,
  getTalentConfig,
} from '@/lib/api/generated/endpoints/talent/talent';
import type { TalentConfigDTO, TalentConfigVersionDTO } from '@/lib/api/generated/model';
import { CreateTalentConfigVersionBody } from '@/lib/api/generated/zod/talent/talent.zod';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

import { DateTime } from '../../components/date-time';
import { ToggleSection } from '../../components/toggle-section';
import {
  BAND_ROWS,
  configBody,
  configDefaults,
  configFormSchema,
  TALENT_CATEGORIES,
} from '../model';
import { type TalentReadContext, TalentRead } from './talent-read';

/**
 * Talent yapılandırması (`getTalentConfig`, `createTalentConfigVersion`; yalnız talent denetçisi, gerekçeli,
 * denetlenir). Yürürlükteki sürüm ve sinyal kataloğu; yeni sürüm (`k-flag · R`) **hemen** yürürlüğe girer: bundan sonra
 * yazılan her defter satırı onunla dondurulur, sonraki gece puanlaması onunla yapılır (geri alınamaz; ancak yeni bir
 * sürümle değiştirilir) → açık onay kapısı. Parametreler her seferinde tam gönderilir; sinyal tanımı yalnız değiştiyse.
 * Değerler: puanlar cp (1 puan = 100 cp), oranlar baz puan (10000 = %100).
 */
export function TalentConfigPanel({ reauth }: { reauth: ReauthKind }) {
  const t = useTranslations('admin.talent.config');
  return (
    <TalentRead<TalentConfigDTO>
      id="admin-talent-config"
      title={t('title')}
      intro={t('intro')}
      submitLabel={t('submit')}
      read={async (_input, headers) => okData(await getTalentConfig({ headers }))}
    >
      {(config, context) => <ConfigView config={config} context={context} reauth={reauth} />}
    </TalentRead>
  );
}

function ConfigView({
  config,
  context,
  reauth,
}: {
  config: TalentConfigDTO;
  context: TalentReadContext;
  reauth: ReauthKind;
}) {
  const t = useTranslations('admin.talent.config');
  const [notice, setNotice] = useState<string>();
  const active = config.active_version as TalentConfigVersionDTO | null;
  return (
    <div>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      <h3>{t('activeTitle')}</h3>
      {active ? (
        <DescriptionList>
          <dt>{t('version')}</dt>
          <dd>
            <code>{active.config_version_id}</code>
          </dd>
          <dt>{t('effectiveFrom')}</dt>
          <dd>
            <DateTime iso={active.effective_from} />
          </dd>
          {active.notes ? (
            <>
              <dt>{t('notes')}</dt>
              <dd>{active.notes}</dd>
            </>
          ) : null}
          <dt>{t('params')}</dt>
          <dd>
            {t('paramsLine', {
              shrink: active.params.shrink_k,
              cohort: active.params.cohort_min,
              lookback: active.params.lookback_days,
            })}
          </dd>
          <dt>{t('bands')}</dt>
          <dd>
            <CardList>
              {active.params.bands.map((b) => (
                <CardListItem key={b.band}>
                  {t('bandLine', { band: b.band, pct: b.min_pct_bp, mult: b.mult_bp })}
                </CardListItem>
              ))}
            </CardList>
          </dd>
        </DescriptionList>
      ) : (
        <p>{t('noVersion')}</p>
      )}
      <h3>{t('signalsTitle')}</h3>
      <CardList>
        {config.signal_defs.map((s) => (
          <CardListItem key={s.code}>
            <p>
              <code>{s.code}</code> · {s.category} · {s.enabled ? t('enabled') : t('disabled')} ·{' '}
              {t('signalLine', {
                base: s.base_points_cp,
                daily: s.daily_cap_cp ?? '—',
                weekly: s.weekly_cap_cp ?? '—',
                halfLife: s.half_life_days ?? '—',
              })}
              {s.excluded_when_sensitive ? <> · {t('excludedSensitive')}</> : null}
            </p>
          </CardListItem>
        ))}
      </CardList>
      <ToggleSection label={t('newVersion.open')}>
        {(close) => (
          <AcknowledgeGate warning={t('newVersion.warning')} label={t('newVersion.ack')}>
            <NewVersionForm
              config={config}
              reauth={reauth}
              headers={context.headers}
              onCancel={close}
              onDone={async () => {
                close();
                setNotice(t('newVersion.done'));
                await context.reload();
              }}
            />
          </AcknowledgeGate>
        )}
      </ToggleSection>
    </div>
  );
}

const REAUTH = CreateTalentConfigVersionBody.shape.reauth;

function NewVersionForm({
  config,
  reauth,
  headers,
  onCancel,
  onDone,
}: {
  config: TalentConfigDTO;
  reauth: ReauthKind;
  headers: Record<string, string>;
  onCancel: () => void;
  onDone: () => Promise<void>;
}) {
  const t = useTranslations('admin.talent.config.newVersion');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const reauthLabels = useReauthLabels(reauth);
  const form = useApiForm(configFormSchema.extend({ reauth: reauthSchema(REAUTH, reauth) }), {
    ...configDefaults(config),
    reauth: EMPTY_REAUTH,
  });
  const labels: Record<string, string> = {
    shrink_k: t('shrinkK'),
    cohort_min: t('cohortMin'),
    lookback_days: t('lookbackDays'),
    min_account_age_days_for_likes: t('minAccountAge'),
    min_event_confirmed: t('minEventConfirmed'),
    min_event_distinct_checkins: t('minEventCheckins'),
    ...Object.fromEntries(TALENT_CATEGORIES.map((c) => [`caps.${c}`, t('cap', { category: c })])),
    ...Object.fromEntries(
      Array.from({ length: BAND_ROWS }, (_, i) => [
        [`bands.${i}.min_pct_bp`, t('bandMinPct', { band: i + 1 })],
        [`bands.${i}.mult_bp`, t('bandMult', { band: i + 1 })],
      ]).flat(),
    ),
    ...Object.fromEntries(
      config.signal_defs.flatMap((s) => [
        [`signals.${s.code}.base_points_cp`, t('signalBase', { code: s.code })],
        [`signals.${s.code}.daily_cap_cp`, t('signalDaily', { code: s.code })],
        [`signals.${s.code}.weekly_cap_cp`, t('signalWeekly', { code: s.code })],
        [`signals.${s.code}.half_life_days`, t('signalHalfLife', { code: s.code })],
        [`signals.${s.code}.enabled`, t('signalEnabled', { code: s.code })],
      ]),
    ),
    notes: t('notes'),
    ...reauthLabels,
  };
  return (
    <ApiForm
      id="admin-talent-config-version"
      form={form}
      labels={labels}
      submit={(values) =>
        guard(async () => {
          const dirtySignals = form.formState.dirtyFields.signals ?? {};
          const changed = Object.keys(dirtySignals).filter((code) =>
            Object.values(dirtySignals[code] ?? {}).some(Boolean),
          );
          const body = { ...configBody(values, changed), reauth: values.reauth };
          return okData(
            await createTalentConfigVersion(body, {
              headers: { ...headers, ...idempotency.headers(body) },
            }),
          );
        })
      }
      onSuccess={async () => {
        idempotency.reset();
        await onDone();
      }}
    >
      <fieldset>
        <legend>{t('paramsLegend')}</legend>
        <TextField name="shrink_k" inputMode="numeric" hint={t('shrinkKHint')} required />
        <TextField name="cohort_min" inputMode="numeric" hint={t('cohortMinHint')} required />
        <TextField name="lookback_days" inputMode="numeric" hint={t('lookbackDaysHint')} required />
        <TextField name="min_account_age_days_for_likes" inputMode="numeric" hint={t('offHint')} />
        <TextField name="min_event_confirmed" inputMode="numeric" hint={t('offHint')} />
        <TextField name="min_event_distinct_checkins" inputMode="numeric" hint={t('offHint')} />
      </fieldset>
      <fieldset>
        <legend>{t('capsLegend')}</legend>
        {TALENT_CATEGORIES.map((c) => (
          <TextField key={c} name={`caps.${c}`} inputMode="numeric" required />
        ))}
      </fieldset>
      <fieldset>
        <legend>{t('bandsLegend')}</legend>
        <p>{t('bandsHint')}</p>
        {Array.from({ length: BAND_ROWS }, (_, i) => (
          <div key={i}>
            <TextField name={`bands.${i}.min_pct_bp`} inputMode="numeric" />
            <TextField name={`bands.${i}.mult_bp`} inputMode="numeric" />
          </div>
        ))}
      </fieldset>
      <fieldset>
        <legend>{t('signalsLegend')}</legend>
        <p>{t('signalsHint')}</p>
        {config.signal_defs.map((s) => (
          <fieldset key={s.code}>
            <legend>
              <code>{s.code}</code>
            </legend>
            <TextField name={`signals.${s.code}.base_points_cp`} inputMode="numeric" required />
            <TextField name={`signals.${s.code}.daily_cap_cp`} inputMode="numeric" />
            <TextField name={`signals.${s.code}.weekly_cap_cp`} inputMode="numeric" />
            <TextField name={`signals.${s.code}.half_life_days`} inputMode="numeric" />
            <CheckboxField name={`signals.${s.code}.enabled`} />
          </fieldset>
        ))}
      </fieldset>
      <TextAreaField name="notes" hint={t('notesHint')} rows={3} />
      <ReauthField kind={reauth} />
      <SubmitButton>{t('submit')}</SubmitButton>
      <button type="button" onClick={onCancel} className={buttonVariants({ variant: 'outline' })}>
        {t('cancel')}
      </button>
    </ApiForm>
  );
}
