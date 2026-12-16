import { z } from 'zod';

import { descriptionToText, textToDescription } from '@/features/events-manage/description';
import { optionalFileSchema } from '@/features/files/upload';
import { dispatchChannels } from '@/features/outreach/channels';
import {
  checkDimensions,
  definitionFormShape,
  EMPTY_DEFINITION_VALUES,
} from '@/features/segments/definition';
import type {
  EventCardDTO,
  EventRefDTO,
  MediaBody,
  OpportunityBody,
  PostDTO,
  PostPatchBody,
  PostWriteBody,
  SegmentDefinitionDTO,
  TargetedPostBody,
} from '@/lib/api/generated/model';
import {
  CreatePostBody,
  createPostBodyMediaMax,
  createPostBodyOpportunityEligibleYearsMax,
  CreateTargetedPostBody,
} from '@/lib/api/generated/zod/feed/feed.zod';
import { blankAsUndefined } from '@/lib/forms/schema';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';
import type { PanelKind } from '@/lib/routes';

/**
 * Gönderi formu ↔ gövde (`createPost`, `createTargetedPost`, `updatePost`; WEB-011). Saf; birim testli.
 *
 * - Kurallar sözleşmeden (`CreatePostBody` …). Türün gerektirdikleri (metin gönderisi gövde, görsel gönderisi 1–10
 *   görsel, etkinlik paylaşımı yayımlanmış public etkinlik: kulübün kendi ya da başka bir kuruluşun, Q-24; hassas
 *   etkinliği yalnız kendi kuruluşu paylaşır, fırsat çağrısı fırsat + gövde), görsellerin taranmış
 *   olması, kitle eşiği Go'da; Go'nun alan hatası (`body.media`, `body.opportunity.external_url` …) aynı adlı alana
 *   düşer (form alanları gövde adlarını taşır).
 * - Gövde düz metindir (`events-manage/description.ts`, etkinlik açıklamasıyla aynı Tiptap alt kümesi): zengin gövde
 *   değiştirilmedikçe gönderilmez.
 * - Yalnız seçili türün alanları gönderilir (görünmeyen alan gövdeye girmez).
 * - Görseller formda dosya yuvalarıdır (`media.<i>.file` + `alt_text`); yüklenip kimlikleri `media`'ya girer.
 */
const C = CreatePostBody.shape;
const T = CreateTargetedPostBody.shape;
const O = C.opportunity.unwrap().shape;
const M = C.media.unwrap().element.shape;
type Clearable = NonNullable<PostPatchBody['clear']>[number];

export const POST_KINDS = C.kind.options;
export const POST_AUDIENCES = C.audience_kind.unwrap().options;
export const OPPORTUNITY_TYPES = O.type.options;
export const WORK_MODES = O.work_mode.unwrap().options;
export const MAX_IMAGES = createPostBodyMediaMax;
/**
 * Uygun sınıf çipleri (koro-design#3 A34): sözleşmede `eligible_years` "Class years 1-8", `maxItems` sınıf sayısı;
 * sabit yazılmaz, `maxItems`'tan türer (1…N). Go değeri yine denetler.
 */
export const CLASS_YEARS: readonly string[] = Array.from(
  { length: createPostBodyOpportunityEligibleYearsMax },
  (_, i) => String(i + 1),
);

/**
 * Başvuru yolu ipucu (03 §5.7; Go `cleanOpportunity`): `contact_request` yalnız şirket gönderisinde; kulüp ve
 * üniversite dış bağlantıyla başvurtur. Go yine denetler; burası yalnız anlamsız seçeneği göstermemek için.
 */
export const APPLY_VIAS: Record<PanelKind, readonly z.infer<typeof O.apply_via>[]> = {
  club: ['external_url'],
  university: ['external_url'],
  company: O.apply_via.options,
};

/**
 * Şirket gönderisi her zaman ticaridir (sözleşme `createPost`: "A company post is always commercial"; WEB-052):
 * şirket formunda ticari etiket seçimi yok, değer baştan `true` (gövdede de öyle gider).
 */
export const ALWAYS_COMMERCIAL: Record<PanelKind, boolean> = {
  club: false,
  university: false,
  company: true,
};

const text = (schema: z.ZodString) => blankAsUndefined(schema.optional());

const years = z.preprocess(
  (value) => (Array.isArray(value) ? value : typeof value === 'string' ? [value] : []),
  z.array(z.coerce.number().int()).max(createPostBodyOpportunityEligibleYearsMax),
);

const imageSlot = z.object({
  file: optionalFileSchema('post_media'),
  alt_text: M.alt_text.unwrap(),
});

const contentShape = {
  kind: C.kind,
  title: C.title.unwrap(),
  body_json: z.string(),
  commercial_flag: z.boolean(),
  event_id: z.string(),
  media: z.array(imageSlot).max(MAX_IMAGES),
  opportunity: z.object({
    type: O.type,
    apply_via: O.apply_via,
    external_url: text(O.external_url.unwrap()),
    city: text(O.city.unwrap()),
    deadline: text(O.deadline.unwrap()),
    work_mode: blankAsUndefined(O.work_mode.unwrap().optional()),
    eligible_years: years,
  }),
};

export const postFormSchema = z.object({
  ...contentShape,
  audience_kind: C.audience_kind.unwrap(),
});

/**
 * Etkinlik paylaşımında seçilebilecek etkinlik (Q-24): kulübün kendi ya da başka bir kuruluşun yayımlanmış public
 * etkinliği; düzenleyen kuruluş (`org`) her seçenekte görünür (bağlı etkinlik artık görünmüyorsa yalnız başlık).
 */
export type EventOption = { value: string; title: string; org?: string };

/**
 * Sözleşmenin paylaşım kuralının ipucu ("event_share: a published public event"): seçeneklere yalnız yayımlanmış ve
 * herkese açık etkinlik girer (oturumlu liste üyelere/üniversiteye açık etkinlikleri de döndürebilir). Kulübün **kendi**
 * etkinliğinde bu yeter (organizatör kendi yayındaki public etkinliğini bayraktan bağımsız paylaşır; BE-133).
 */
export function isShareableEvent(e: Pick<EventCardDTO, 'status' | 'visibility'>): boolean {
  return e.status === 'published' && e.visibility === 'public';
}

/**
 * Aramada bulunan etkinlik bu kulübün gönderisinde paylaşılabilir mi (Q-24, BE-133): başka kuruluşun etkinliğinde Go'nun
 * `shareable_by_others` bayrağı (yayında + public + hassas kategori/hassas kulüp değil; okunamazsa false; `createPost`'un
 * 422 `body.event_id` kuralıyla aynı kaynak), kendi etkinliğinde `isShareableEvent`. Yalnız ipucu: karar Go'da.
 */
export function canShareEvent(
  e: Pick<EventCardDTO, 'status' | 'visibility' | 'shareable_by_others' | 'org'>,
  orgId: string,
): boolean {
  if (!isShareableEvent(e)) return false;
  return e.org.org_id === orgId || e.shareable_by_others;
}

export function toEventOption(e: Pick<EventCardDTO, 'event_id' | 'title' | 'org'>): EventOption {
  return { value: e.event_id, title: e.title, org: e.org.name };
}

/**
 * Gönderiye bağlı etkinliğin seçeneği (`PostDTO.event`, `EventRefDTO`): düzenleyen org BE-133'ten beri özetin içinde
 * (`org`; ek `getEvent` okuması yok). Org okunamadıysa (Go `org`'u göndermez) yalnız başlık.
 */
export function toEventRefOption(e: Pick<EventRefDTO, 'event_id' | 'title' | 'org'>): EventOption {
  return { value: e.event_id, title: e.title, ...(e.org ? { org: e.org.name } : {}) };
}

/** Sayfanın verdiği seçenekler + aramadan seçilenler (aynı etkinlik bir kez; sayfanınki önce). */
export function mergeEventOptions(
  base: readonly EventOption[],
  added: readonly EventOption[],
): EventOption[] {
  const out = [...base];
  for (const option of added) {
    if (!out.some((o) => o.value === option.value)) out.push(option);
  }
  return out;
}

/**
 * Hedefli gönderi: kitle (kulüp: kendi üyeleri, şirket: formda tanımlanan kitle — `definition`, WEB-052 — ya da kayıtlı
 * segment) + isteğe bağlı bildirim. Kitle tanımı düzenlenebilirse (şirket) boyut sayısı ön denetimi (1–4) yalnız tanımla
 * hedeflerken uygulanır; sabit tanımlı panelde (kulüp) `definition` alanı kullanılmaz.
 */
export const AUDIENCE_SOURCES = ['definition', 'segment'] as const;

export function targetedPostSchema({ editableDefinition }: { editableDefinition: boolean }) {
  return z
    .object({
      ...contentShape,
      audience_source: z.enum(AUDIENCE_SOURCES),
      segment_id: z.string(),
      definition: definitionFormShape,
      notify: z.boolean(),
      dispatch: z.object({
        channels: z.preprocess(
          (value) => (Array.isArray(value) ? value : typeof value === 'string' ? [value] : []),
          z.array(T.dispatch.unwrap().shape.channels.element),
        ),
      }),
    })
    .superRefine((values, ctx) => {
      if (values.audience_source === 'segment' && !values.segment_id) {
        ctx.addIssue({ code: 'custom', path: ['segment_id'], message: FORM_ERROR_KEYS.choose });
      }
      if (editableDefinition && values.audience_source === 'definition') {
        checkDimensions(values.definition, ctx);
      }
      // Sözleşme: bildirim en az bir kanal ister (`channels` minItems 1).
      if (values.notify && values.dispatch.channels.length === 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['dispatch', 'channels'],
          message: FORM_ERROR_KEYS.choose,
        });
      }
    });
}

/** Sabit tanımlı panelin (kulüp) şeması. */
export const targetedPostFormSchema = targetedPostSchema({ editableDefinition: false });

export type PostFormInput = z.input<typeof postFormSchema>;
export type PostFormValues = z.output<typeof postFormSchema>;
export type TargetedPostFormInput = z.input<ReturnType<typeof targetedPostSchema>>;
export type TargetedPostFormValues = z.output<ReturnType<typeof targetedPostSchema>>;
type ContentValues = Pick<PostFormValues, keyof typeof contentShape>;

function newContent(kind: PanelKind): z.input<z.ZodObject<typeof contentShape>> {
  return {
    kind: 'text',
    title: '',
    body_json: '',
    commercial_flag: ALWAYS_COMMERCIAL[kind],
    event_id: '',
    media: [{ alt_text: '' }],
    opportunity: {
      type: OPPORTUNITY_TYPES[0]!,
      apply_via: APPLY_VIAS[kind][0]!,
      external_url: '',
      city: '',
      deadline: '',
      work_mode: '',
      eligible_years: [],
    },
  };
}

export function newPostDefaults(kind: PanelKind): PostFormInput {
  return { ...newContent(kind), audience_kind: 'public' };
}

export function newTargetedPostDefaults(kind: PanelKind): TargetedPostFormInput {
  return {
    ...newContent(kind),
    audience_source: 'definition',
    segment_id: '',
    definition: EMPTY_DEFINITION_VALUES,
    notify: false,
    dispatch: { channels: [] },
  };
}

/** Mevcut gönderi (`getPost`) → düzenleme formu; gövdenin düz metin olup olmadığı da döner. */
export function postDefaults(
  post: PostDTO,
  kind: PanelKind,
): { values: PostFormInput; plainBody: boolean } {
  const body = descriptionToText(post.body_json);
  const base = newContent(kind);
  const op = post.opportunity;
  return {
    plainBody: body.plain,
    values: {
      ...base,
      kind: post.kind,
      title: post.title ?? '',
      body_json: body.text,
      commercial_flag: post.commercial_label,
      event_id: post.event?.event_id ?? '',
      media: [{ alt_text: '' }],
      opportunity: op
        ? {
            type: op.type,
            apply_via: op.apply_via,
            external_url: op.external_url ?? '',
            city: op.city ?? '',
            deadline: op.deadline ?? '',
            work_mode: op.work_mode ?? '',
            eligible_years: (op.eligible_years ?? []).map(String),
          }
        : base.opportunity,
      audience_kind: 'public',
    },
  };
}

/** Dolu görsel yuvalarının dosyaları (yükleme sırası = gönderi sırası). */
export function chosenImages(values: Pick<ContentValues, 'media'>): {
  file: File;
  alt_text: string;
}[] {
  return values.media.flatMap((slot) =>
    slot.file ? [{ file: slot.file, alt_text: slot.alt_text.trim() }] : [],
  );
}

/** Yüklenen dosya kimlikleri + alternatif metinler → `media` gövdesi. */
export function mediaBody(
  images: readonly { alt_text: string }[],
  fileIds: readonly string[],
): MediaBody[] {
  return fileIds.map((file_id, i) => {
    const alt = images[i]?.alt_text;
    return alt ? { file_id, alt_text: alt } : { file_id };
  });
}

function opportunityBody(op: ContentValues['opportunity']): OpportunityBody {
  const out: OpportunityBody = { type: op.type, apply_via: op.apply_via };
  if (op.apply_via === 'external_url' && op.external_url) out.external_url = op.external_url;
  if (op.city) out.city = op.city;
  if (op.deadline) out.deadline = op.deadline;
  if (op.work_mode) out.work_mode = op.work_mode;
  if (op.eligible_years.length > 0) out.eligible_years = op.eligible_years;
  return out;
}

function contentBody(values: ContentValues, media?: MediaBody[]): PostWriteBody {
  const out: PostWriteBody = { kind: values.kind };
  if (values.title.trim()) out.title = values.title;
  const body = textToDescription(values.body_json);
  if (body) out.body_json = body;
  if (values.commercial_flag) out.commercial_flag = true;
  if (values.kind === 'event_share' && values.event_id) out.event_id = values.event_id;
  if (values.kind === 'opportunity_call') out.opportunity = opportunityBody(values.opportunity);
  if (values.kind === 'image' && media) out.media = media;
  return out;
}

export function createPostBody(values: PostFormValues, media?: MediaBody[]): PostWriteBody {
  return { ...contentBody(values, media), audience_kind: values.audience_kind };
}

/** Seçili kanallar; ticari gönderide uygulama içi kanal (sonradan gizlendiyse) düşer. */
function notifyChannels(values: TargetedPostFormValues) {
  const allowed: readonly string[] = dispatchChannels(values.commercial_flag);
  return values.dispatch.channels.filter((c) => allowed.includes(c));
}

/**
 * Hedefli gönderinin gövdesi. Kitle: kayıtlı segment ya da verilen tanım (kulüp: sayfanın `club = [kulüp]`'ü; şirket:
 * formun tanımı, `toDefinition`; kapsam kuralı Go'da, 03 k16). Bildirim seçildiyse `dispatch` (ticari olup olmadığına gönderinin niteliğiyle Go karar verir).
 */
export function targetedPostBody(
  values: TargetedPostFormValues,
  definition: SegmentDefinitionDTO,
  media?: MediaBody[],
): TargetedPostBody {
  const audience =
    values.audience_source === 'segment' ? { segment_id: values.segment_id } : { definition };
  return {
    ...contentBody(values, media),
    audience,
    ...(values.notify ? { dispatch: { channels: notifyChannels(values) } } : {}),
  };
}

/** react-hook-form `dirtyFields` değeri (iç içe nesne/dizi) en az bir değişiklik taşıyor mu. */
export function isDirty(value: unknown): boolean {
  if (value === true) return true;
  if (value && typeof value === 'object') return Object.values(value).some(isDirty);
  return false;
}

/**
 * Düzenlemenin PATCH gövdesi: yalnız değişenler; boşaltılan başlık/gövde `clear`'a. Yeni görsel seçildiyse `media`
 * hepsinin yerine geçer (sözleşme: "Replaces every image"). Tür, kitle ve ticari etiket düzenleme formunda yok.
 */
export function postPatchBody(
  values: PostFormValues,
  dirty: Partial<Record<keyof PostFormValues, unknown>>,
  media?: MediaBody[],
): PostPatchBody {
  const body: PostPatchBody = {};
  const clear = new Set<Clearable>();
  if (isDirty(dirty.title)) {
    if (values.title.trim()) body.title = values.title;
    else clear.add('title');
  }
  if (isDirty(dirty.body_json)) {
    const doc = textToDescription(values.body_json);
    if (doc) body.body_json = doc;
    else clear.add('body_json');
  }
  if (values.kind === 'event_share' && isDirty(dirty.event_id) && values.event_id) {
    body.event_id = values.event_id;
  }
  if (values.kind === 'opportunity_call' && isDirty(dirty.opportunity)) {
    body.opportunity = opportunityBody(values.opportunity);
  }
  if (values.kind === 'image' && media && media.length > 0) body.media = media;
  return { ...body, ...(clear.size > 0 ? { clear: [...clear] } : {}) };
}
