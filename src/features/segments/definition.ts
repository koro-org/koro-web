import { z } from 'zod';

import { todayIn } from '@/features/audit/filters';
import type { EventCardDTO, SegmentDefinitionDTO } from '@/lib/api/generated/model';
import {
  CreateSegmentBody,
  createSegmentBodyDefinitionEventMax,
  createSegmentBodyDefinitionYearMax,
} from '@/lib/api/generated/zod/outreach/outreach.zod';

/**
 * Şirket segmentinin kitle tanımı (WEB-046, BE-161; saf, birim testli). Boyutlar sözleşmenin `SegmentDefinitionDTO`'su:
 * bir boyutun içinde VEYA, boyutlar arasında VE; kapsam, eşik (k ≥ 10) ve etkinliğin hedeflenebilirliği Go'da. Web'de
 * düzenlenen boyutlar sınıf (`year`) ve etkinlik (`event` + `event_attended`); üniversite/bölüm/kulüp boyutu formda
 * yoktur, mevcut segmentte varsa **aynen korunur** (`PreservedDimensions`). Kulüp ve üniversite paneli bu tanımı
 * kullanmaz (kulüp: kendi üyeleri; etkinlik boyutu yalnız şirket ve platform, 422 `outreach.target_out_of_scope`).
 */

/**
 * Go'nun `maxDimensions`'ı (sözleşme metni: "one to four dimensions"; `audience_dim_count` CHECK 1–4). Sözleşmede makine
 * okunur sınır olmadığından sabit; Go'nun kararı yine 422 `body.definition`.
 */
export const MAX_DIMENSIONS = 4;
export const MAX_EVENTS = createSegmentBodyDefinitionEventMax;
/** Sınıf yılları 1…8 (sözleşme: `year` en çok 8 değer, "Class years (1-8)"). */
export const CLASS_YEARS: readonly number[] = Array.from(
  { length: createSegmentBodyDefinitionYearMax },
  (_, i) => i + 1,
);

const DIMENSIONS = ['uni', 'dept', 'year', 'club', 'event'] as const;

/** Tanımın kullandığı boyut sayısı (boş olmayan dizi; `event_attended` boyut değildir). */
export function dimensionCount(definition: SegmentDefinitionDTO): number {
  return DIMENSIONS.filter((key) => (definition[key]?.length ?? 0) > 0).length;
}

/** Formda olmayan, mevcut segmentten aynen taşınan boyutlar. */
export type PreservedDimensions = Pick<SegmentDefinitionDTO, 'uni' | 'dept' | 'club'>;

export function preservedDimensions(definition: SegmentDefinitionDTO): PreservedDimensions {
  return {
    ...(definition.uni?.length ? { uni: definition.uni } : {}),
    ...(definition.dept?.length ? { dept: definition.dept } : {}),
    ...(definition.club?.length ? { club: definition.club } : {}),
  };
}

export const DEFINITION_ERROR_KEYS = {
  none: 'segments.definition.noDimension',
  tooMany: 'segments.definition.tooManyDimensions',
} as const;

/**
 * Boyut sayısı sorununun alanı: tanımın kendisi (`definition`). Go'nun `body.definition` konumlu 422'si de buraya
 * bağlanır (`fieldForLocation`; `body.definition.year` gibi iç konumlar kendi alanına).
 */
export const DIMENSIONS_FIELD = 'definition';

const definitionFormShape = z.object({
  /** `ChoiceGroup` değerleri metindir; gövdede tamsayı. */
  year: z.array(z.string()),
  event: CreateSegmentBody.shape.definition.shape.event.unwrap(),
  event_attended: z.boolean(),
});

export type DefinitionFormValues = z.input<typeof definitionFormShape>;

/** Form değerleri + korunan boyutlar → gövdenin tanımı. `event_attended` yalnız etkinlik varken gider. */
export function toDefinition(
  values: DefinitionFormValues,
  preserved: PreservedDimensions = {},
): SegmentDefinitionDTO {
  const year = values.year.map(Number).sort((a, b) => a - b);
  return {
    ...preserved,
    ...(year.length ? { year } : {}),
    ...(values.event.length ? { event: [...values.event] } : {}),
    ...(values.event.length && values.event_attended ? { event_attended: true } : {}),
  };
}

/** Mevcut tanım → form değerleri. */
export function definitionValues(definition: SegmentDefinitionDTO): DefinitionFormValues {
  return {
    year: (definition.year ?? []).map(String),
    event: [...(definition.event ?? [])],
    event_attended: Boolean(definition.event?.length && definition.event_attended),
  };
}

/**
 * Oluşturma/düzenleme formunun şeması: ad (sözleşmeden) + tanım. Boyut sayısının ön denetimi (en az 1, en çok 4;
 * korunan boyutlar dahil) Go'nun kuralının kopyası değil ipucudur; karar Go'nun.
 */
export function companySegmentSchema(preserved: PreservedDimensions = {}) {
  return z
    .object({ name: CreateSegmentBody.shape.name, definition: definitionFormShape })
    .superRefine((values, ctx) => {
      const count = dimensionCount(toDefinition(values.definition, preserved));
      if (count === 0 || count > MAX_DIMENSIONS) {
        ctx.addIssue({
          code: 'custom',
          path: [DIMENSIONS_FIELD],
          message: count === 0 ? DEFINITION_ERROR_KEYS.none : DEFINITION_ERROR_KEYS.tooMany,
        });
      }
    });
}

export type CompanySegmentValues = z.output<ReturnType<typeof companySegmentSchema>>;

function sameDefinition(a: SegmentDefinitionDTO, b: SegmentDefinitionDTO): boolean {
  const norm = (d: SegmentDefinitionDTO) =>
    JSON.stringify({
      uni: [...(d.uni ?? [])].sort(),
      dept: [...(d.dept ?? [])].sort(),
      year: [...(d.year ?? [])].sort((x, y) => x - y),
      club: [...(d.club ?? [])].sort(),
      event: [...(d.event ?? [])].sort(),
      event_attended: Boolean(d.event?.length && d.event_attended),
    });
  return norm(a) === norm(b);
}

/**
 * Düzenlemenin PATCH gövdesi: yalnız değişen (tanım değişmediyse gönderilmez, kitle yeniden sayılmaz ve sayım hakkı
 * harcanmaz). Hiçbir şey değişmediyse boş gövde → Go `outreach.empty_patch`.
 */
export function segmentPatch(
  current: { name: string; definition: SegmentDefinitionDTO },
  values: CompanySegmentValues,
): { name?: string; definition?: SegmentDefinitionDTO } {
  const definition = toDefinition(values.definition, preservedDimensions(current.definition));
  return {
    ...(values.name !== current.name ? { name: values.name } : {}),
    ...(sameDefinition(definition, current.definition) ? {} : { definition }),
  };
}

/** Go'nun hedefleme penceresi (`TargetingWindow`): son 365 gün içinde başlamış ya da ileride. */
export const TARGETING_WINDOW_DAYS = 365;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Etkinlik aramasının `starts_from`'u: bugünden 365 gün önceki Istanbul günü (Go tarih biçimini o günün başı sayar).
 * Pencerenin ucundaki etkinliği Go `targetable: false` döndürür; seçim yine bayrağa bakar.
 */
export function targetingStartsFrom(now: Date): string {
  return todayIn(new Date(now.getTime() - TARGETING_WINDOW_DAYS * DAY_MS));
}

/** Seçilmiş etkinliğin gösterimi (başlık + düzenleyen; okunamadıysa yalnız kimlik, `targetable` false). */
export type ChosenEvent = { value: string; title?: string; org?: string; targetable: boolean };

export function toChosenEvent(
  e: Pick<EventCardDTO, 'event_id' | 'title' | 'org' | 'targetable'>,
): ChosenEvent {
  return { value: e.event_id, title: e.title, org: e.org.name, targetable: e.targetable };
}
