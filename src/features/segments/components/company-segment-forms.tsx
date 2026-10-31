'use client';

import { useTranslations } from 'next-intl';
import { Fragment, useState } from 'react';
import { useFormContext, useFormState, useWatch } from 'react-hook-form';

import { ApiForm, fieldErrorKey, fieldId, useFormMeta } from '@/components/forms/api-form';
import { CheckboxField, ChoiceGroup, SubmitButton, TextField } from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { StaleNotice } from '@/components/forms/stale-notice';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { ChipList, ChipListItem } from '@/components/ui/card-list';
import { FieldError, FieldHint, fieldClasses } from '@/components/ui/field';
import {
  EVENT_SEARCH_PAGE_SIZE,
  EventSearch,
  type EventSearchRow,
  toEventSearchRow,
} from '@/features/events/components/event-search';
import { AudienceCount } from '@/features/outreach/components/audience-count';
import { useRouter } from '@/i18n/navigation';
import { listEvents } from '@/lib/api/generated/endpoints/events/events';
import { createSegment, updateSegment } from '@/lib/api/generated/endpoints/outreach/outreach';
import type { SegmentDefinitionDTO, SegmentDTO } from '@/lib/api/generated/model';
import type { CursorPage } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { useApiForm, useKeyTranslator } from '@/lib/forms/use-api-form';
import { type EtagVersion, useEtagVersion } from '@/lib/forms/use-etag';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { orgPanelPaths } from '@/lib/routes';

import {
  type ChosenEvent,
  CLASS_YEARS,
  companySegmentSchema,
  type DefinitionFormValues,
  definitionValues,
  dimensionCount,
  DIMENSIONS_FIELD,
  MAX_DIMENSIONS,
  MAX_EVENTS,
  type PreservedDimensions,
  preservedDimensions,
  segmentPatch,
  targetingStartsFrom,
  toDefinition,
} from '../definition';

/**
 * Şirket segmenti (WEB-046; BE-161, Q-39): ad + kitle tanımı (sınıf, etkinlikler + "yalnız katılanlar"). Oluşturma
 * `createSegment` (`Idempotency-Key`), düzenleme `updateSegment` (`If-Match` = `getSegment`'in ETag'i; yalnız değişen,
 * tanım değişmezse yeniden sayım yok). Etkinlik araması `listEvents` (`q` + `starts_from` = bugün − 365 gün, en yeni
 * yayımlanan önce; ham istek, bellekte); yalnız Go'nun `targetable` bayrağı olan etkinlik eklenir, gerisi görünür ama
 * seçilemez. Kapsam, hedeflenebilirlik (422 `outreach.event_not_targetable`), eşik (k ≥ 10) ve ticari rıza Go'da.
 * Segment kişisel veri taşımaz (toplu tanım).
 */
function useDefinitionLabels() {
  const t = useTranslations('segments');
  return {
    name: t('form.name'),
    [DIMENSIONS_FIELD]: t('definition.dimensionsLabel'),
    'definition.year': t('definition.year'),
    'definition.event': t('definition.events'),
    'definition.event_attended': t('definition.attended'),
  } as const;
}

export function CreateCompanySegmentForm({ orgId }: { orgId: string }) {
  const t = useTranslations('segments.form');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const labels = useDefinitionLabels();
  const form = useApiForm(companySegmentSchema(), {
    name: '',
    definition: { year: [], event: [], event_attended: false },
  });
  return (
    <SectionCard aria-labelledby="segment-create-title">
      <h2 id="segment-create-title">{t('createTitle')}</h2>
      <p>{t('definitionNote.company')}</p>
      <ApiForm
        id="segment-create"
        form={form}
        labels={labels}
        submit={(values) =>
          guard(async () => {
            const body = { name: values.name, definition: toDefinition(values.definition) };
            return okData(await createSegment(orgId, body, { headers: idempotency.headers(body) }));
          })
        }
        onSuccess={(segment) =>
          router.push(orgPanelPaths('company', orgId).segment(segment.segment_id))
        }
      >
        <TextField name="name" required hint={t('nameHint')} />
        <DefinitionFields orgId={orgId} preserved={{}} chosen={[]} />
        <SubmitButton>{t('create')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}

type EditableSegment = Pick<SegmentDTO, 'segment_id' | 'name' | 'definition'>;

export function EditCompanySegmentForm({
  orgId,
  segment,
  etag,
  events,
}: {
  orgId: string;
  segment: EditableSegment;
  etag?: string;
  /** Tanımdaki etkinliklerin gösterimi (sunucu `getEvent` ile okur; okunamayan yalnız kimlikle). */
  events: readonly ChosenEvent[];
}) {
  const version = useEtagVersion(etag);
  return (
    <Fragment key={version.generation}>
      <StaleNotice stale={version.stale} />
      <EditForm orgId={orgId} segment={segment} version={version} events={events} />
    </Fragment>
  );
}

function EditForm({
  orgId,
  segment,
  version,
  events,
}: {
  orgId: string;
  segment: EditableSegment;
  version: EtagVersion;
  events: readonly ChosenEvent[];
}) {
  const t = useTranslations('segments.form');
  const router = useRouter();
  const guard = useStepUpGuard();
  const labels = useDefinitionLabels();
  const [saved, setSaved] = useState(false);
  const [current, setCurrent] = useState({ name: segment.name, definition: segment.definition });
  const preserved = preservedDimensions(current.definition);
  const form = useApiForm(companySegmentSchema(preserved), {
    name: current.name,
    definition: definitionValues(current.definition),
  });
  return (
    <>
      <p>{t('editNote')}</p>
      <SavedStatus saved={saved} />
      <ApiForm
        id="segment-edit"
        form={form}
        labels={labels}
        submit={(values) =>
          guard(async () => {
            setSaved(false);
            const body = segmentPatch(current, values);
            return okData(
              await version.send((headers) =>
                updateSegment(orgId, segment.segment_id, body, { headers }),
              ),
            );
          })
        }
        onSuccess={(updated) => {
          setCurrent({ name: updated.name, definition: updated.definition });
          form.reset({ name: updated.name, definition: definitionValues(updated.definition) });
          setSaved(true);
          router.refresh();
        }}
      >
        <TextField name="name" required hint={t('nameHint')} />
        <DefinitionFields orgId={orgId} preserved={preserved} chosen={events} />
        <SubmitButton>{t('saveChanges')}</SubmitButton>
      </ApiForm>
    </>
  );
}

/** Tanımın alanları: sınıf, etkinlikler, yalnız katılanlar, boyut sayacı ve kitle sayımı (düğmeyle). */
function DefinitionFields({
  orgId,
  preserved,
  chosen,
}: {
  orgId: string;
  preserved: PreservedDimensions;
  chosen: readonly ChosenEvent[];
}) {
  const t = useTranslations('segments.definition');
  const values = useWatch({ name: 'definition' }) as DefinitionFormValues;
  const definition = toDefinition(values, preserved);
  return (
    <fieldset className={fieldClasses.fieldset}>
      <legend className={fieldClasses.legend}>{t('group')}</legend>
      <p>{t('intro', { max: MAX_DIMENSIONS })}</p>
      <PreservedNote preserved={preserved} />
      <ChoiceGroup
        name="definition.year"
        options={CLASS_YEARS.map((year) => ({
          value: String(year),
          label: t('yearOption', { year }),
        }))}
        hint={t('yearHint')}
      />
      <EventDimension chosen={chosen} />
      {values.event.length > 0 ? (
        <CheckboxField name="definition.event_attended" hint={t('attendedHint')} />
      ) : null}
      <DimensionCounter definition={definition} />
      <AudienceCount orgId={orgId} definition={definition} />
    </fieldset>
  );
}

function PreservedNote({ preserved }: { preserved: PreservedDimensions }) {
  const t = useTranslations('segments.definition');
  if (!preserved.uni && !preserved.dept && !preserved.club) return null;
  return (
    <p>
      {t('preserved', {
        uni: preserved.uni?.length ?? 0,
        dept: preserved.dept?.length ?? 0,
        club: preserved.club?.length ?? 0,
      })}
    </p>
  );
}

/** Boyut sayısı (en çok 4) ve formun boyut hatası; hata özetindeki bağlantı buraya odaklanır. */
function DimensionCounter({ definition }: { definition: SegmentDefinitionDTO }) {
  const t = useTranslations('segments.definition');
  const { id } = useFormMeta();
  const { control } = useFormContext();
  const { errors } = useFormState({ control, name: DIMENSIONS_FIELD });
  const { tk } = useKeyTranslator();
  const errorKey = fieldErrorKey(errors, DIMENSIONS_FIELD);
  const counterId = fieldId(id, DIMENSIONS_FIELD);
  return (
    <div className={fieldClasses.root}>
      {errorKey ? <FieldError id={`${counterId}-error`}>{tk(errorKey)}</FieldError> : null}
      <p
        id={counterId}
        tabIndex={-1}
        role="status"
        aria-describedby={errorKey ? `${counterId}-error` : undefined}
      >
        {t('dimensions', { count: dimensionCount(definition), max: MAX_DIMENSIONS })}
      </p>
    </div>
  );
}

async function searchTargetable(q: string, cursor?: string): Promise<CursorPage<EventSearchRow>> {
  const page = okData(
    await listEvents({
      q,
      limit: EVENT_SEARCH_PAGE_SIZE,
      starts_from: targetingStartsFrom(new Date()),
      sort: '-published_at',
      ...(cursor ? { cursor } : {}),
    }),
  );
  return {
    items: page.items.map((e) => toEventSearchRow(e, e.targetable)),
    next_cursor: page.next_cursor,
  };
}

/**
 * Etkinlik boyutu: seçilenler (başlık + düzenleyen; "Çıkar" düğmesi) + arama. Seçim formun `definition.event`
 * değeridir (kimlik dizisi); gösterim bilgisi yalnız bileşen belleğinde.
 */
function EventDimension({ chosen }: { chosen: readonly ChosenEvent[] }) {
  const t = useTranslations('segments.definition');
  const { id } = useFormMeta();
  const { setValue, control } = useFormContext();
  const { errors } = useFormState({ control, name: 'definition.event' });
  const { tk } = useKeyTranslator();
  const selected = useWatch({ name: 'definition.event' }) as string[];
  const [known, setKnown] = useState<readonly ChosenEvent[]>(chosen);
  const errorKey = fieldErrorKey(errors, 'definition.event');
  const listId = fieldId(id, 'definition.event');

  const update = (next: string[]) =>
    setValue('definition.event', next, { shouldDirty: true, shouldValidate: true });
  const add = (row: EventSearchRow) => {
    setKnown((list) =>
      list.some((e) => e.value === row.value)
        ? list
        : [...list, { value: row.value, title: row.title, org: row.org, targetable: true }],
    );
    if (!selected.includes(row.value)) update([...selected, row.value]);
  };
  const remove = (value: string) => update(selected.filter((v) => v !== value));
  const describe = (value: string) => known.find((e) => e.value === value);

  return (
    <div className={fieldClasses.fieldset} role="group" aria-labelledby={`${listId}-title`}>
      <p id={`${listId}-title`} className={fieldClasses.legend}>
        {t('events')}
      </p>
      <FieldHint>{t('eventsHint', { max: MAX_EVENTS })}</FieldHint>
      <FieldHint>{t('eventsConsent')}</FieldHint>
      {errorKey ? <FieldError id={`${listId}-error`}>{tk(errorKey)}</FieldError> : null}
      <div id={listId} tabIndex={-1} aria-live="polite">
        {selected.length === 0 ? (
          <p>{t('eventsNone')}</p>
        ) : (
          <ChipList>
            {selected.map((value) => {
              const e = describe(value);
              const title = e?.title ?? t('unknownEvent');
              return (
                <ChipListItem key={value}>
                  {e?.title && e.org ? t('chosen', { title: e.title, org: e.org }) : title}
                  {e?.targetable === false ? <> · {t('notTargetable')}</> : null}{' '}
                  <button
                    type="button"
                    aria-label={t('removeLabel', { title })}
                    onClick={() => remove(value)}
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                  >
                    {t('remove')}
                  </button>
                </ChipListItem>
              );
            })}
          </ChipList>
        )}
      </div>
      <EventSearch
        search={searchTargetable}
        title={t('search.title')}
        intro={t('search.intro')}
        empty={t('search.empty')}
        unavailable={t('search.unavailable')}
        onPick={add}
      />
    </div>
  );
}
