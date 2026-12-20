'use client';

import { TriangleAlertIcon, XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { useFormContext, useFormState, useWatch } from 'react-hook-form';

import { fieldErrorKey, fieldId, useFormMeta } from '@/components/forms/api-form';
import { CheckboxField, ChoiceGroup } from '@/components/forms/fields';
import {
  ItemSearch,
  SEARCH_PAGE_SIZE,
  SEARCH_Q_MIN,
  type SearchPage,
  type SearchRow,
} from '@/components/item-search';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { ChipList, ChipListItem } from '@/components/ui/card-list';
import { FieldError, FieldHint, fieldClasses } from '@/components/ui/field';
import {
  EventSearch,
  type EventSearchRow,
  toEventSearchRow,
} from '@/features/events/components/event-search';
import { AudienceCount } from '@/features/outreach/components/audience-count';
import type { ValueFloor } from '@/features/outreach/use-value-floor';
import type { FlaggedValue } from '@/features/outreach/value-floor';
import {
  listClubs,
  listDepartments,
  listUniversities,
} from '@/lib/api/generated/endpoints/directory/directory';
import { listEvents } from '@/lib/api/generated/endpoints/events/events';
import type { SegmentDefinitionDTO, SegmentDTO } from '@/lib/api/generated/model';
import {
  listClubsQueryQMax,
  listDepartmentsQueryQMax,
  listUniversitiesQueryQMax,
} from '@/lib/api/generated/zod/directory/directory.zod';
import type { CursorPage } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { cn } from '@/lib/utils';

import {
  type ChosenItem,
  type ChosenItems,
  CLASS_YEARS,
  CLUB_CATEGORY_CHOICES,
  type DefinitionFormValues,
  dimensionCount,
  DIMENSIONS_FIELD,
  MAX_CHOICES,
  MAX_DIMENSIONS,
  type PickerDimension,
  targetingStartsFrom,
  toChosenDepartment,
  toDefinition,
} from '../definition';

/**
 * Şirketin kitle tanımı alanları (WEB-046, WEB-052, WEB-090): üniversite, bölüm, sınıf, kulüp, kulüp kategorisi,
 * etkinlik (+ yalnız katılanlar), boyut sayacı ve kitle sayımı (düğmeyle). Yalnız şirket düzenleyicisinde kullanılır
 * (kulüp ve üniversite formunda tanım boyutu yok; kulüp kategorisi orada Go'da 422 `outreach.target_out_of_scope`).
 * Kulüp kategorisi seçenekleri sözleşmenin sabit listesi (hassas kategori ve "Diğer" yok), etiketleri kulüp kataloğuyla
 * ortak. Değer alt sınırı reddinde (BE-203) `floor.flagged` seçimi "çok az öğrenci" diye işaretlenir; sayı yok.
 * Segment formu ve şirketin hedefli gönderi formu ortak kullanır; alan adları
 * `definition.*` (formun şemasında `definitionFormShape`). Seçicilerin araması dizin/etkinlik listesinin `q`'su (ham
 * istek, bellekte; `ItemSearch`); yalnız Go'nun seçilebilir dediği eklenir (etkinlik `targetable`, hassas kulüp
 * `membership_private` hayır). Seçim formun kimlik dizisidir; gösterim bilgisi yalnız bileşen belleğinde. Kapsam, eşik
 * (k ≥ 10) ve rıza süzgeci Go'da.
 */
export function useDefinitionLabels() {
  const t = useTranslations('segments.definition');
  return {
    [DIMENSIONS_FIELD]: t('dimensionsLabel'),
    'definition.uni': t('pickers.uni.title'),
    'definition.dept': t('pickers.dept.title'),
    'definition.year': t('year'),
    'definition.club': t('pickers.club.title'),
    'definition.club_category': t('clubCategory'),
    'definition.event': t('pickers.event.title'),
    'definition.event_attended': t('attended'),
  } as const;
}

export function DefinitionFields({
  orgId,
  chosen,
  floor,
  editor,
}: {
  orgId: string;
  chosen: ChosenItems;
  floor: ValueFloor;
  /**
   * Kitle düzenleyicisi düzeni (WEB-113 prototip `kitle.html`): solda ad (`before`) + "Ölçütler" başlığı ve sayaç +
   * boyutlar, sağda yapışkan "Tahmini kitle" kartı (sayım + formun eylemi `actions`). Verilmezse alt alta (hedefli
   * gönderi formu).
   */
  editor?: {
    before: ReactNode;
    actions: ReactNode;
    saved?: Pick<SegmentDTO, 'definition' | 'count' | 'last_counted_at'>;
  };
}) {
  const t = useTranslations('segments.definition');
  const tCategories = useTranslations('clubs.categories');
  const values = useWatch({ name: 'definition' }) as DefinitionFormValues;
  const definition = toDefinition(values);
  const { flagged } = floor;
  // Düzenleyici (prototip `kitle.html`): boyut başına etiket + "N seçili" + çipler; açıklama paragrafı yok.
  const compact = editor !== undefined;
  const secili = (dimension: 'year' | 'club_category') => {
    const count = (values[dimension] as readonly string[]).length;
    return compact && count > 0 ? t('selected', { count }) : undefined;
  };
  // Seçenek grubunda işaret yalnız seçili değerde (seçim kalkınca işaret de kalkar; seçicide çip zaten gider).
  const choice = (dimension: 'year' | 'club_category', value: string, label: string) => ({
    value,
    label:
      isFlagged(flagged, dimension, value) &&
      (values[dimension] as readonly string[]).includes(value) ? (
        <>
          {label} <TooSmallBadge />
        </>
      ) : (
        label
      ),
  });
  const fields = (
    <>
      <PickerField dimension="uni" chosen={chosen.uni} flagged={flagged} compact={compact}>
        {(add) => <UniversitySearch onPick={add} compact={compact} />}
      </PickerField>
      <PickerField dimension="dept" chosen={chosen.dept} flagged={flagged} compact={compact}>
        {(add) => <DepartmentSearch onPick={add} compact={compact} />}
      </PickerField>
      <ChoiceGroup
        name="definition.year"
        options={CLASS_YEARS.map((year) => choice('year', String(year), t('yearOption', { year })))}
        hint={compact ? undefined : t('yearHint')}
        appearance={compact ? 'cip' : 'kutu'}
        legendEnd={compact ? secili('year') : undefined}
      />
      <PickerField dimension="club" chosen={chosen.club} flagged={flagged} compact={compact}>
        {(add) => <ClubSearch onPick={add} compact={compact} />}
      </PickerField>
      <ChoiceGroup
        name="definition.club_category"
        options={CLUB_CATEGORY_CHOICES.map((category) =>
          choice('club_category', category, tCategories(category)),
        )}
        hint={compact ? undefined : t('clubCategoryHint')}
        appearance={compact ? 'cip' : 'kutu'}
        legendEnd={compact ? secili('club_category') : undefined}
      />
      <PickerField
        dimension="event"
        chosen={chosen.event}
        flagged={flagged}
        compact={compact}
        extraHint={t('eventsConsent')}
      >
        {(add) => <TargetableEventSearch onPick={add} compact={compact} />}
      </PickerField>
      {values.event.length > 0 ? (
        compact ? (
          <CheckboxField name="definition.event_attended" appearance="cip" />
        ) : (
          <CheckboxField name="definition.event_attended" hint={t('attendedHint')} />
        )
      ) : null}
    </>
  );
  if (editor) {
    return (
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-5">
          <div className="[&_input]:max-w-none [&>div]:mb-0">{editor.before}</div>
          <fieldset className="m-0 flex min-w-0 flex-col gap-5 border-0 p-0">
            <legend className="sr-only">{t('group')}</legend>
            <div className="flex flex-wrap items-baseline justify-between gap-3 border-t pt-2">
              <h2 className="m-0 panel-baslik-2">{t('criteria')}</h2>
              <DimensionCounter definition={definition} compact />
            </div>
            <p className="m-0 panel-govde-kucuk text-muted-foreground">{t('editorIntro')}</p>
            {fields}
          </fieldset>
        </div>
        <AudienceCount
          orgId={orgId}
          definition={definition}
          floor={floor}
          variant="aside"
          saved={editor.saved}
          actions={editor.actions}
          empty={dimensionCount(definition) === 0}
        />
      </div>
    );
  }
  return (
    <fieldset className={fieldClasses.fieldset}>
      <legend className={fieldClasses.legend}>{t('group')}</legend>
      <p>{t('intro', { max: MAX_DIMENSIONS })}</p>
      {fields}
      <DimensionCounter definition={definition} />
      <AudienceCount orgId={orgId} definition={definition} floor={floor} />
    </fieldset>
  );
}

function isFlagged(flagged: FlaggedValue | undefined, dimension: string, value: string): boolean {
  return flagged?.dimension === dimension && flagged.value === value;
}

/** Alt sınır reddindeki seçimin işareti (sayı yok; neden alanın hatasında ve sayımın iletisinde). */
function TooSmallBadge() {
  const t = useTranslations('segments.definition');
  return <Badge variant="warning">{t('tooSmall')}</Badge>;
}

/** Boyut sayısı (en çok 4) ve formun boyut hatası; hata özetindeki bağlantı buraya odaklanır. */
function DimensionCounter({
  definition,
  compact = false,
}: {
  definition: SegmentDefinitionDTO;
  compact?: boolean;
}) {
  const t = useTranslations('segments.definition');
  const { id } = useFormMeta();
  const { control } = useFormContext();
  const { errors } = useFormState({ control, name: DIMENSIONS_FIELD });
  const { tk } = useKeyTranslator();
  const errorKey = fieldErrorKey(errors, DIMENSIONS_FIELD);
  const counterId = fieldId(id, DIMENSIONS_FIELD);
  return (
    <div className={compact ? 'flex flex-col items-end gap-1' : fieldClasses.root}>
      {errorKey ? <FieldError id={`${counterId}-error`}>{tk(errorKey)}</FieldError> : null}
      <p
        className={
          compact ? 'm-0 panel-govde-kucuk font-semibold text-muted-foreground' : undefined
        }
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

const warningChip =
  'bg-warning text-warning-foreground ring-1 ring-warning-foreground/50 ring-inset';

function TargetWarning({ children }: { children: string }) {
  return (
    <span className="flex items-start gap-1 font-normal">
      <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      {children}
    </span>
  );
}

/**
 * Seçici boyutu (ortak): seçilenler (ad + ek bilgi; "Çıkar" düğmesi) + boyutun araması (`children(add)`). Seçim formun
 * `definition.<boyut>` değeridir; en çok `MAX_CHOICES[boyut]` (sözleşme), fazlası eklenmez.
 */
function PickerField({
  dimension,
  chosen,
  flagged,
  extraHint,
  compact = false,
  children,
}: {
  dimension: PickerDimension;
  chosen: readonly ChosenItem[];
  flagged?: FlaggedValue;
  extraHint?: string;
  /** Düzenleyici görünümü: başlık + "N seçili", seçimler çip; yalnız kulüpte görünür not (hassas kulüp). */
  compact?: boolean;
  children: (add: (item: ChosenItem) => void) => ReactNode;
}) {
  const t = useTranslations(`segments.definition.pickers.${dimension}`);
  const tCommon = useTranslations('segments.definition');
  const name = `definition.${dimension}`;
  const { id } = useFormMeta();
  const { setValue, control } = useFormContext();
  const { errors } = useFormState({ control, name });
  const { tk } = useKeyTranslator();
  const selected = useWatch({ name }) as string[];
  const [known, setKnown] = useState<readonly ChosenItem[]>(chosen);
  const errorKey = fieldErrorKey(errors, name);
  const listId = fieldId(id, name);
  const max = MAX_CHOICES[dimension];

  const update = (next: string[]) =>
    setValue(name, next, { shouldDirty: true, shouldValidate: true });
  const add = (item: ChosenItem) => {
    setKnown((list) => (list.some((e) => e.value === item.value) ? list : [...list, item]));
    if (!selected.includes(item.value) && selected.length < max) update([...selected, item.value]);
  };
  const remove = (value: string) => update(selected.filter((v) => v !== value));
  const describe = (value: string) => known.find((e) => e.value === value);

  if (compact) {
    return (
      <div
        className="flex min-w-0 flex-col gap-2"
        role="group"
        aria-labelledby={`${listId}-title`}
        aria-describedby={`${listId}-hint`}
      >
        <p id={`${listId}-title`} className={fieldClasses.chipLegend}>
          {t('title')}
          {selected.length > 0 ? (
            <span className="font-normal text-muted-foreground">
              {tCommon('selected', { count: selected.length })}
            </span>
          ) : null}
        </p>
        <p id={`${listId}-hint`} className="sr-only">
          {t('hint', { max })}
        </p>
        {errorKey ? <FieldError id={`${listId}-error`}>{tk(errorKey)}</FieldError> : null}
        {/* Seçim yokken boş kap ızgara boşluğu bırakmasın (`empty:-mt-2`); odak hedefi olarak yerinde kalır. */}
        <div id={listId} tabIndex={-1} aria-live="polite" className="empty:-mt-2">
          {selected.length > 0 ? (
            <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
              {selected.map((value) => {
                const item = describe(value);
                const title = item?.title ?? t('unknown');
                return (
                  <li
                    key={value}
                    className={cn(
                      'inline-flex max-w-full min-h-9 items-center gap-2 rounded-[18px] py-1 ps-4 pe-1 text-sm font-semibold',
                      item?.targetable === false ? warningChip : 'bg-koro-mor text-koro-mor-ustu',
                    )}
                  >
                    <span className="min-w-0">
                      {item?.title && item.detail
                        ? tCommon('chosen', { title: item.title, detail: item.detail })
                        : title}
                      {item?.closed ? (
                        <>
                          {' '}
                          <Badge variant="warning">{tCommon('closed')}</Badge>
                        </>
                      ) : null}
                      {isFlagged(flagged, dimension, value) ? (
                        <>
                          {' '}
                          <TooSmallBadge />
                        </>
                      ) : null}
                      {item?.targetable === false ? (
                        <TargetWarning>{t('notTargetable')}</TargetWarning>
                      ) : null}
                    </span>
                    <button
                      type="button"
                      aria-label={t('removeLabel', { title })}
                      onClick={() => remove(value)}
                      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-current/10 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring lg:size-8"
                    >
                      <XIcon aria-hidden="true" className="size-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
        {dimension === 'club' ? (
          <p className="m-0 panel-govde-kucuk text-muted-foreground">{t('note')}</p>
        ) : null}
        {/* Rıza süzgeci (KVKK şeffaflığı): prototipte yok, bilinçli olarak görünür kaldı (WEB-121). */}
        {extraHint ? (
          <p className="m-0 panel-govde-kucuk text-muted-foreground">{extraHint}</p>
        ) : null}
        {selected.length < max ? (
          children(add)
        ) : (
          <p className="m-0 panel-govde-kucuk text-muted-foreground">{tCommon('full', { max })}</p>
        )}
      </div>
    );
  }
  return (
    <div className={fieldClasses.fieldset} role="group" aria-labelledby={`${listId}-title`}>
      <p id={`${listId}-title`} className={fieldClasses.legend}>
        {t('title')}
      </p>
      <FieldHint>{t('hint', { max })}</FieldHint>
      {extraHint ? <FieldHint>{extraHint}</FieldHint> : null}
      {errorKey ? <FieldError id={`${listId}-error`}>{tk(errorKey)}</FieldError> : null}
      <div id={listId} tabIndex={-1} aria-live="polite">
        {selected.length === 0 ? (
          <p>{t('none')}</p>
        ) : (
          <ChipList>
            {selected.map((value) => {
              const item = describe(value);
              const title = item?.title ?? t('unknown');
              return (
                <ChipListItem
                  key={value}
                  className={
                    item?.targetable === false ? cn('rounded-2xl', warningChip) : undefined
                  }
                >
                  {item?.title && item.detail
                    ? tCommon('chosen', { title: item.title, detail: item.detail })
                    : title}
                  {item?.closed ? (
                    <>
                      {' '}
                      <Badge variant="warning">{tCommon('closed')}</Badge>
                    </>
                  ) : null}
                  {isFlagged(flagged, dimension, value) ? (
                    <>
                      {' '}
                      <TooSmallBadge />
                    </>
                  ) : null}
                  {item?.targetable === false ? (
                    <TargetWarning>{t('notTargetable')}</TargetWarning>
                  ) : null}{' '}
                  <button
                    type="button"
                    aria-label={t('removeLabel', { title })}
                    onClick={() => remove(value)}
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                  >
                    {tCommon('remove')}
                  </button>
                </ChipListItem>
              );
            })}
          </ChipList>
        )}
      </div>
      {selected.length < max ? children(add) : <p>{tCommon('full', { max })}</p>}
    </div>
  );
}

/** Dizin araması satırı: ad + ek bilgi (şehir, üniversite); seçilen öğe `chosen` (verildiyse). */
type DirectoryRow = SearchRow & { title: string; detail?: string; chosen?: ChosenItem };

const pageOptions = (q: string, cursor?: string) => ({
  q,
  limit: SEARCH_PAGE_SIZE,
  ...(cursor ? { cursor } : {}),
});

/** Dizin aramalarının metin alt ağaçları (bölümün üniversite adımı `dept.scope`). */
type SearchTexts = 'uni.search' | 'dept.scope' | 'dept.search' | 'club.search';

function useSearchTexts(texts: SearchTexts) {
  const all = {
    'uni.search': useTranslations('segments.definition.pickers.uni.search'),
    'dept.scope': useTranslations('segments.definition.pickers.dept.scope'),
    'dept.search': useTranslations('segments.definition.pickers.dept.search'),
    'club.search': useTranslations('segments.definition.pickers.club.search'),
  };
  return all[texts] as (typeof all)['uni.search'];
}

function DirectorySearch({
  texts,
  search,
  max,
  onPick,
  compact,
}: {
  texts: SearchTexts;
  search: SearchPage<DirectoryRow>;
  max: number;
  onPick: (row: DirectoryRow) => void;
  compact?: boolean;
}) {
  const t = useSearchTexts(texts);
  const tCommon = useTranslations('segments.definition');
  return (
    <ItemSearch
      search={search}
      onPick={onPick}
      title={t('title')}
      intro={t('intro')}
      empty={t('empty')}
      unavailable={t('unavailable')}
      query={{ label: t('q'), hint: t('qHint', { min: SEARCH_Q_MIN, max }), max }}
      renderRow={(row) =>
        row.detail ? tCommon('chosen', { title: row.title, detail: row.detail }) : row.title
      }
      pickLabel={(row) => t('pickLabel', { title: row.title })}
      compact={compact}
    />
  );
}

async function searchUniversities(q: string, cursor?: string): Promise<CursorPage<DirectoryRow>> {
  const page = okData(await listUniversities({ ...pageOptions(q, cursor), sort: 'name' }));
  return {
    items: page.items.map((u) => ({
      value: u.university_id,
      title: u.name,
      detail: u.city,
      pickable: true,
    })),
    next_cursor: page.next_cursor,
  };
}

type SearchProps = { onPick: (item: ChosenItem) => void; compact?: boolean };

function UniversitySearch({ onPick, compact }: SearchProps) {
  return (
    <DirectorySearch
      compact={compact}
      texts="uni.search"
      search={searchUniversities}
      max={listUniversitiesQueryQMax}
      onPick={(row) => onPick({ value: row.value, title: row.title, targetable: true })}
    />
  );
}

/**
 * Bölüm araması iki adımlı: bölüm listesi üniversiteye bağlı (`listDepartments`), bu yüzden önce aramanın üniversitesi
 * seçilir (formun değeri değildir; bölüm üniversitesini zaten belirler). Satır ve seçilen bölüm, Go'nun verdiği
 * üniversite adıyla görünür (`DepartmentDTO.university`, BE-166).
 */
function DepartmentSearch({ onPick, compact }: SearchProps) {
  const t = useTranslations('segments.definition.pickers.dept');
  const [university, setUniversity] = useState<{ id: string; name: string }>();
  if (!university) {
    return (
      <DirectorySearch
        compact={compact}
        texts="dept.scope"
        search={searchUniversities}
        max={listUniversitiesQueryQMax}
        onPick={(row) => setUniversity({ id: row.value, name: row.title })}
      />
    );
  }
  const search = async (q: string, cursor?: string): Promise<CursorPage<DirectoryRow>> => {
    const page = okData(await listDepartments(university.id, pageOptions(q, cursor)));
    return {
      items: page.items.map((d) => {
        const chosen = toChosenDepartment(d);
        return {
          value: chosen.value,
          title: d.name,
          detail: chosen.detail,
          pickable: true,
          chosen,
        };
      }),
      next_cursor: page.next_cursor,
    };
  };
  return (
    <>
      <p className={compact ? 'm-0 panel-govde-kucuk text-muted-foreground' : undefined}>
        {t('scopeChosen', { name: university.name })}{' '}
        <button
          type="button"
          onClick={() => setUniversity(undefined)}
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
        >
          {t('scopeChange')}
        </button>
      </p>
      <DirectorySearch
        compact={compact}
        key={university.id}
        texts="dept.search"
        search={search}
        max={listDepartmentsQueryQMax}
        onPick={(row) =>
          onPick(
            row.chosen ?? {
              value: row.value,
              title: row.title,
              detail: row.detail,
              targetable: true,
            },
          )
        }
      />
    </>
  );
}

async function searchClubs(q: string, cursor?: string): Promise<CursorPage<DirectoryRow>> {
  const page = okData(await listClubs({ ...pageOptions(q, cursor), sort: 'name' }));
  return {
    items: page.items.map((c) => ({
      value: c.club_id,
      title: c.name,
      // Hassas kulüp şirket kitlesine giremez (03 k16; Go 422 `outreach.sensitive_target`).
      pickable: !c.membership_private,
    })),
    next_cursor: page.next_cursor,
  };
}

function ClubSearch({ onPick, compact }: SearchProps) {
  return (
    <DirectorySearch
      compact={compact}
      texts="club.search"
      search={searchClubs}
      max={listClubsQueryQMax}
      onPick={(row) => onPick({ value: row.value, title: row.title, targetable: true })}
    />
  );
}

async function searchTargetable(q: string, cursor?: string): Promise<CursorPage<EventSearchRow>> {
  const page = okData(
    await listEvents({
      ...pageOptions(q, cursor),
      starts_from: targetingStartsFrom(new Date()),
      sort: '-published_at',
    }),
  );
  return {
    items: page.items.map((e) => toEventSearchRow(e, e.targetable)),
    next_cursor: page.next_cursor,
  };
}

/**
 * Etkinlik araması: `listEvents` `q` + `starts_from` = bugün − 365 gün, en yeni yayımlanan önce; yalnız Go'nun
 * `targetable` bayrağı olan etkinlik eklenir (422 `outreach.event_not_targetable`).
 */
function TargetableEventSearch({ onPick, compact }: SearchProps) {
  const t = useTranslations('segments.definition.pickers.event.search');
  return (
    <EventSearch
      compact={compact}
      search={searchTargetable}
      title={t('title')}
      intro={t('intro')}
      empty={t('empty')}
      unavailable={t('unavailable')}
      onPick={(row) =>
        onPick({ value: row.value, title: row.title, detail: row.org, targetable: true })
      }
    />
  );
}
