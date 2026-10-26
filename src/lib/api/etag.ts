import { ApiError } from './http';

/**
 * İyimser eşzamanlılık (Go BE-111 `httpx.CheckIfMatch`, 04 §1.9): sürümlü kaynağın okuması `ETag` döner, güncellemesi
 * aynı değeri `If-Match`'te ister. Başlık yoksa 428 `precondition_required`, değer bayatsa (başkası arada güncelledi)
 * 412 `precondition_failed`. Değer opaktır: istemci yalnız taşır, çözmez, karşılaştırmaz. Saf; birim testli.
 */
export const IF_MATCH_HEADER = 'If-Match';

/** Orval yanıtının (`{ data, status, headers }`) ya da `Response`'un `ETag`'i; yoksa `undefined`. */
export function etagOf(response: { headers?: Pick<Headers, 'get'> } | null | undefined) {
  return response?.headers?.get('ETag') ?? undefined;
}

/** Güncelleme isteğinin başlıkları: ETag varsa `If-Match`. Yoksa boş (Go 428 döner; okuma ETag vermemişse). */
export function ifMatchHeaders(etag: string | undefined): Record<string, string> {
  return etag ? { [IF_MATCH_HEADER]: etag } : {};
}

/** 412: kaynak, okunduktan sonra başkası tarafından değiştirildi (form bayat). */
export function isPreconditionFailed(error: unknown): boolean {
  return error instanceof ApiError && error.status === 412;
}
