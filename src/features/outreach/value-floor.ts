import type { SegmentDefinitionDTO } from '@/lib/api/generated/model';
import { ApiError } from '@/lib/api/http';

/**
 * Kitle değeri alt sınırı (BE-203, Q-53; saf, birim testli). Bir boyutta birden çok değer seçilince her değer diğer
 * ölçütlerle birlikte yeterince öğrenciye ulaşmalı; ulaşmayan ilk değer Go'da 422 `outreach.audience_value_too_small`.
 * Yanıt sayı taşımaz, arayüz de sayı göstermez: yalnız hangi seçimin sorun olduğu işaretlenir. Konum isteğin kendi
 * sırasındaki değerdir (`body.definition.dept[2]`; hedefli gönderide `body.audience.definition.dept[2]`); kayıtlı
 * segmentle hedeflemede (`body.audience.segment_id.dept[i]`) sıra segmentin kayıtlı tanımınındır, formda değer
 * işaretlenmez, segment seçimi işaretlenir (`formLocation`).
 */
export const VALUE_TOO_SMALL = 'outreach.audience_value_too_small';

/** Go'nun işaret ettiği seçim: tanımın boyutu (`dept`, `club_category` …) ve o boyuttaki değer (metin). */
export type FlaggedValue = { dimension: string; value: string };

const VALUE_LOCATION = /^body\.(?:audience\.)?definition\.([a-z_]+)\[(\d+)\]$/;

/**
 * Hata alt sınır reddiyse işaretlenecek seçim: konumdaki sıra, gönderilen tanımdaki (`sent`) değere çevrilir; böylece
 * okur o seçimi çıkarınca işaret kendiliğinden kalkar. Başka hata, konumsuz ya da tanımla uyuşmayan konum → undefined.
 */
export function flaggedValue(
  error: unknown,
  sent: SegmentDefinitionDTO | undefined,
): FlaggedValue | undefined {
  if (!(error instanceof ApiError) || error.code !== VALUE_TOO_SMALL || !sent) return undefined;
  const match = VALUE_LOCATION.exec(error.problem?.errors?.[0]?.location ?? '');
  if (!match) return undefined;
  const [, dimension = '', index = ''] = match;
  const list: unknown = sent[dimension as keyof SegmentDefinitionDTO];
  if (!Array.isArray(list)) return undefined;
  const value: unknown = list[Number(index)];
  return value === undefined ? undefined : { dimension, value: String(value) };
}

/**
 * Hedefli gönderinin kitle konumu → formun alanı (`createTargetedPost`; WEB-090): `body.audience.definition.<b>[i]` →
 * `body.definition.<b>[i]` (form `definition.*` alanlarıyla düzenler), `body.audience.segment_id[.…]` →
 * `body.segment_id` (segment seçimi). Öteki konum aynen kalır.
 */
export function formLocation(location: string | undefined): string | undefined {
  if (!location?.startsWith('body.audience.')) return location;
  const rest = location.slice('body.audience.'.length);
  if (rest === 'segment_id' || rest.startsWith('segment_id.') || rest.startsWith('segment_id['))
    return 'body.segment_id';
  return `body.${rest}`;
}

/** Hatanın kitle konumlarını forma çevirir (`formLocation`); çevrilecek konum yoksa hata aynen döner. */
export function withFormLocations(error: unknown): unknown {
  if (!(error instanceof ApiError) || !error.problem?.errors?.length) return error;
  const errors = error.problem.errors;
  if (!errors.some((e) => e.location?.startsWith('body.audience.'))) return error;
  return new ApiError(
    error.status,
    { ...error.problem, errors: errors.map((e) => ({ ...e, location: formLocation(e.location) })) },
    error.retryAfter,
  );
}
