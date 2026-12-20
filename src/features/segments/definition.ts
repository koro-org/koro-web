import { z } from 'zod';

import { todayIn } from '@/features/audit/filters';
import type {
  ClubCardDTO,
  DepartmentDTO,
  EventCardDTO,
  SegmentDefinitionDTO,
  UniversityDTO,
} from '@/lib/api/generated/model';
import {
  CreateSegmentBody,
  createSegmentBodyDefinitionClubMax,
  createSegmentBodyDefinitionDeptMax,
  createSegmentBodyDefinitionEventMax,
  createSegmentBodyDefinitionUniMax,
  createSegmentBodyDefinitionYearMax,
} from '@/lib/api/generated/zod/outreach/outreach.zod';

/**
 * Şirket segmentinin (ve şirketin hedefli gönderisinin) kitle tanımı (WEB-046, WEB-052; BE-161; saf, birim testli).
 * Boyutlar sözleşmenin `SegmentDefinitionDTO`'su: bir boyutun içinde VEYA, boyutlar arasında VE; kapsam, eşik (k ≥ 10),
 * hassas kulüp yasağı, değer alt sınırı (BE-203) ve etkinliğin hedeflenebilirliği Go'da. Web'de altı boyut da
 * düzenlenir: üniversite, bölüm, kulüp, etkinlik (arama seçicileri; + `event_attended`), sınıf ve kulüp kategorisi
 * (sabit seçenekler, BE-207). Kulüp ve üniversite paneli bu tanımı kullanmaz (kulüp: kendi üyeleri; etkinlik ve kulüp
 * kategorisi boyutu yalnız şirket ve platform, 422 `outreach.target_out_of_scope`).
 */

/**
 * Go'nun `maxDimensions`'ı (sözleşme metni: "one to four dimensions"; `audience_dim_count` CHECK 1–4). Sözleşmede makine
 * okunur sınır olmadığından sabit; Go'nun kararı yine 422 `body.definition`.
 */
export const MAX_DIMENSIONS = 4;
const D = CreateSegmentBody.shape.definition.shape;
/** Seçici boyutlarının üst sınırı (sözleşme: her biri en çok 100). */
export const MAX_CHOICES = {
  uni: createSegmentBodyDefinitionUniMax,
  dept: createSegmentBodyDefinitionDeptMax,
  club: createSegmentBodyDefinitionClubMax,
  event: createSegmentBodyDefinitionEventMax,
} as const;
export const MAX_EVENTS = MAX_CHOICES.event;
/**
 * Kulüp kategorisi seçenekleri (BE-207; sözleşmenin sabit listesi, sırası korunur). Hassas kategoriler (inanç, siyaset,
 * kimlik) ve "Diğer" sözleşmede yoktur; etiketleri kulüp kataloğuyla ortak (`clubs.categories.<değer>`).
 */
export const CLUB_CATEGORY_CHOICES = D.club_category.unwrap().element.options;
export type ClubCategoryChoice = (typeof CLUB_CATEGORY_CHOICES)[number];

/** Sınıf yılları 1…8 (sözleşme: `year` en çok 8 değer, "Class years (1-8)"). */
export const CLASS_YEARS: readonly number[] = Array.from(
  { length: createSegmentBodyDefinitionYearMax },
  (_, i) => i + 1,
);

const DIMENSIONS = ['uni', 'dept', 'year', 'club', 'club_category', 'event'] as const;
/** Arama seçicisiyle düzenlenen boyutlar (kimlik dizisi). */
export const PICKER_DIMENSIONS = ['uni', 'dept', 'club', 'event'] as const;
export type PickerDimension = (typeof PICKER_DIMENSIONS)[number];

/** Tanımın kullandığı boyut sayısı (boş olmayan dizi; `event_attended` boyut değildir). */
export function dimensionCount(definition: SegmentDefinitionDTO): number {
  return DIMENSIONS.filter((key) => (definition[key]?.length ?? 0) > 0).length;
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

export const definitionFormShape = z.object({
  uni: D.uni.unwrap(),
  dept: D.dept.unwrap(),
  club: D.club.unwrap(),
  /** `ChoiceGroup` değerleri metindir; gövdede tamsayı. */
  year: z.array(z.string()),
  club_category: D.club_category.unwrap(),
  event: D.event.unwrap(),
  event_attended: z.boolean(),
});

export type DefinitionFormValues = z.input<typeof definitionFormShape>;

export const EMPTY_DEFINITION_VALUES: DefinitionFormValues = {
  uni: [],
  dept: [],
  club: [],
  year: [],
  club_category: [],
  event: [],
  event_attended: false,
};

/**
 * Form değerleri → gövdenin tanımı. Boş boyut gitmez; `event_attended` yalnız etkinlik varken. Kulüp kategorisi
 * seçeneklerin sırasıyla (tıklama sırası değil; aynı seçim aynı gövde).
 */
export function toDefinition(values: DefinitionFormValues): SegmentDefinitionDTO {
  const year = values.year.map(Number).sort((a, b) => a - b);
  const categories = CLUB_CATEGORY_CHOICES.filter((c) => values.club_category.includes(c));
  const ids = (key: PickerDimension) => (values[key].length ? { [key]: [...values[key]] } : {});
  return {
    ...ids('uni'),
    ...ids('dept'),
    ...(year.length ? { year } : {}),
    ...ids('club'),
    ...(categories.length ? { club_category: categories } : {}),
    ...ids('event'),
    ...(values.event.length && values.event_attended ? { event_attended: true } : {}),
  };
}

/** Mevcut tanım → form değerleri. */
export function definitionValues(definition: SegmentDefinitionDTO): DefinitionFormValues {
  return {
    uni: [...(definition.uni ?? [])],
    dept: [...(definition.dept ?? [])],
    club: [...(definition.club ?? [])],
    year: (definition.year ?? []).map(String),
    club_category: [...(definition.club_category ?? [])],
    event: [...(definition.event ?? [])],
    event_attended: Boolean(definition.event?.length && definition.event_attended),
  };
}

/**
 * Boyut sayısının ön denetimi (en az 1, en çok 4): Go'nun kuralının kopyası değil ipucudur; karar Go'nun. Segment
 * formu ve şirketin hedefli gönderi formu (tanımla hedeflerken) kullanır.
 */
export function checkDimensions(values: DefinitionFormValues, ctx: z.RefinementCtx): void {
  const count = dimensionCount(toDefinition(values));
  if (count === 0 || count > MAX_DIMENSIONS) {
    ctx.addIssue({
      code: 'custom',
      path: [DIMENSIONS_FIELD],
      message: count === 0 ? DEFINITION_ERROR_KEYS.none : DEFINITION_ERROR_KEYS.tooMany,
    });
  }
}

/** Oluşturma/düzenleme formunun şeması: ad (sözleşmeden) + tanım. */
export function companySegmentSchema() {
  return z
    .object({ name: CreateSegmentBody.shape.name, definition: definitionFormShape })
    .superRefine((values, ctx) => checkDimensions(values.definition, ctx));
}

export type CompanySegmentValues = z.output<ReturnType<typeof companySegmentSchema>>;

export function sameDefinition(a: SegmentDefinitionDTO, b: SegmentDefinitionDTO): boolean {
  const norm = (d: SegmentDefinitionDTO) =>
    JSON.stringify({
      uni: [...(d.uni ?? [])].sort(),
      dept: [...(d.dept ?? [])].sort(),
      year: [...(d.year ?? [])].sort((x, y) => x - y),
      club: [...(d.club ?? [])].sort(),
      club_category: [...(d.club_category ?? [])].sort(),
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
  const definition = toDefinition(values.definition);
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

/**
 * Seçilmiş bir öğenin gösterimi (seçici boyutları ortak): ad + ek bilgi (etkinlikte düzenleyen, bölümde üniversite).
 * Okunamadıysa yalnız kimlik; `targetable` false ise (etkinlik artık hedeflenemez, kulüp hassas ya da okunamadı) okur
 * onu kaydetmeden önce çıkarır, aksi hâlde Go 422 ile reddeder. `closed`: kapanmış bölüm (BE-166 `is_active=false`;
 * adı korunur, rozetle gösterilir, hedefleme kararı Go'nun).
 */
export type ChosenItem = {
  value: string;
  title?: string;
  detail?: string;
  targetable: boolean;
  closed?: boolean;
};

/** Sayfanın verdiği seçili öğeler, boyut başına. */
export type ChosenItems = Record<PickerDimension, readonly ChosenItem[]>;

export const NO_CHOSEN: ChosenItems = { uni: [], dept: [], club: [], event: [] };

export function toChosenEvent(
  e: Pick<EventCardDTO, 'event_id' | 'title' | 'org' | 'targetable'>,
): ChosenItem {
  return { value: e.event_id, title: e.title, detail: e.org.name, targetable: e.targetable };
}

export function toChosenUniversity(u: Pick<UniversityDTO, 'university_id' | 'name'>): ChosenItem {
  return { value: u.university_id, title: u.name, targetable: true };
}

/** Bölüm adı + üniversitesi (BE-166 `DepartmentDTO.university`); kapanmış bölüm `closed`. */
export function toChosenDepartment(
  d: Pick<DepartmentDTO, 'department_id' | 'name' | 'university' | 'is_active'>,
): ChosenItem {
  return {
    value: d.department_id,
    title: d.name,
    detail: d.university.name,
    targetable: true,
    ...(d.is_active ? {} : { closed: true }),
  };
}

/** Hassas kulüp (`membership_private`) şirket hedeflemesinde yasaktır (422 `outreach.sensitive_target`). */
export function toChosenClub(
  c: Pick<ClubCardDTO, 'club_id' | 'name' | 'membership_private'>,
): ChosenItem {
  return { value: c.club_id, title: c.name, targetable: !c.membership_private };
}
