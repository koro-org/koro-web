import { z } from 'zod';

import { dispatchChannels } from '@/features/outreach/channels';
import { EMPTY_DEFINITION_VALUES } from '@/features/segments/definition';
import type { MediaBody, PostWriteBody, TargetedPostBody } from '@/lib/api/generated/model';
import { CreateTargetedPostBody } from '@/lib/api/generated/zod/feed/feed.zod';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';

import {
  createPostBody,
  newPostDefaults,
  postFormSchema,
  targetedPostBody,
  type PostFormValues,
} from './post-form-model';

/**
 * Şirketin "Duyuru yaz" sihirbazı (koro-design `duyuru-yaz.html`; WEB-114): İçerik · Kime? · Bildirim. Saf; birim testli.
 * İçerik alanları gönderi formuyla aynı (`postFormSchema`, gövde `createPostBody`/`targetedPostBody`); kitle üç seçenek:
 * herkese açık ve takipçiler `createPost` (`audience_kind`), hedefli kitle kayıtlı segmentle `createTargetedPost`
 * (tanım düzenleyicisi kitle sayfasında). Bildirim yalnız hedefli duyuruda ve en az bir kanal seçiliyse gider (ticari
 * ileti: uygulama içi kanal yok, `dispatchChannels`).
 */
export const REACHES = ['public', 'followers', 'targeted'] as const;
export type Reach = (typeof REACHES)[number];

/** Ticari gönderinin bildirim kanalları (şirket gönderisi her zaman ticaridir). */
export const COMPANY_CHANNELS = dispatchChannels(true);

const CHANNEL = CreateTargetedPostBody.shape.dispatch.unwrap().shape.channels.element;

const toArray = (value: unknown) =>
  Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];

export const composeSchema = postFormSchema
  .omit({ audience_kind: true })
  .extend({
    reach: z.enum(REACHES),
    segment_id: z.string(),
    channels: z.preprocess(toArray, z.array(CHANNEL)),
  })
  .superRefine((values, ctx) => {
    if (values.reach === 'targeted' && !values.segment_id) {
      ctx.addIssue({ code: 'custom', path: ['segment_id'], message: FORM_ERROR_KEYS.choose });
    }
  });

export type ComposeInput = z.input<typeof composeSchema>;
export type ComposeValues = z.output<typeof composeSchema>;

/** Adımların alanları (adım geçişinde yalnız o adım denetlenir; Go'nun alan hatası alanın adımına götürür). */
export const STEP_FIELDS = {
  1: ['kind', 'title', 'body_json', 'event_id', 'media', 'opportunity'],
  2: ['reach', 'segment_id'],
  3: ['channels'],
} as const satisfies Record<1 | 2 | 3, readonly string[]>;

export type ComposeStep = keyof typeof STEP_FIELDS;

/** Hata alanının adımı (`opportunity.city` → 1); bilinmeyen alan son adımda kalır. */
export function stepOfField(field: string): ComposeStep {
  for (const step of [1, 2, 3] as const) {
    if (
      (STEP_FIELDS[step] as readonly string[]).some((f) => field === f || field.startsWith(`${f}.`))
    ) {
      return step;
    }
  }
  return 3;
}

export function composeDefaults(reach: Reach): ComposeInput {
  const { audience_kind: _audience, ...content } = newPostDefaults('company');
  return { ...content, kind: 'opportunity_call', reach, segment_id: '', channels: [] };
}

/** Herkese açık / takipçi duyurusunun gövdesi (`createPost`); `publish`: oluşturma ve yayımlama tek istek (BE-243). */
export function composePostBody(values: ComposeValues, media?: MediaBody[]): PostWriteBody {
  const audience_kind: PostFormValues['audience_kind'] =
    values.reach === 'followers' ? 'followers' : 'public';
  return { ...createPostBody({ ...values, audience_kind }, media), publish: true };
}

/** Hedefli duyurunun gövdesi (`createTargetedPost`): kayıtlı segment + seçilen kanallarla bildirim; tek istekte yayım. */
export function composeTargetedBody(values: ComposeValues, media?: MediaBody[]): TargetedPostBody {
  return {
    ...targetedPostBody(
      {
        ...values,
        audience_source: 'segment',
        definition: EMPTY_DEFINITION_VALUES,
        notify: values.channels.length > 0,
        dispatch: { channels: values.channels },
      },
      {},
      media,
    ),
    publish: true,
  };
}
