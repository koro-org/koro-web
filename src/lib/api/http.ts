/**
 * Tarayıcı ve sunucu istemcilerinin ortak parçası (isomorphic; `server-only` içermez).
 * Hata gövdesi RFC 9457 `application/problem+json` → `ApiError` (backend ADR-0012).
 */

export type Problem = {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  /** Backend hata kodu (ör. `events.capacity_full`); çeviri anahtarı bundan türetilir. */
  code?: string;
  /** Alan girdileri; `code` girdinin kendi retinin kodu (BE-140, isteğe bağlı; yoksa problemin `code`'u geçerli). */
  errors?: { location?: string; message?: string; code?: string; value?: unknown }[];
  [key: string]: unknown;
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly problem: Problem | null,
  ) {
    super(problem?.title ?? `HTTP ${status}`);
    this.name = 'ApiError';
  }

  /** Backend hata kodu: `code` alanı ya da `type` URI'sinin son parçası (`urn:koro:problem:<code>`). */
  get code(): string | undefined {
    return this.problem?.code ?? this.problem?.type?.split(':').pop();
  }
}

/** Orval'ın `fetch` istemcisinin beklediği yanıt biçimi. */
export type ApiResponse<T> = { data: T; status: number; headers: Headers };

type SuccessStatus = 200 | 201 | 202 | 204;

/**
 * Orval yanıt birliğinden (`xxxResponseSuccess | xxxResponseError`) başarılı gövdeyi alır. İstemciler 2xx dışını
 * zaten `ApiError` olarak fırlatır; bu yalnız tipi daraltır (ve beklenmedik durumda yine `ApiError` fırlatır).
 */
export function okData<R extends { status: number; data: unknown }>(
  response: R,
): Extract<R, { status: SuccessStatus }>['data'] {
  if (response.status < 200 || response.status >= 300) {
    const problem = response.data && typeof response.data === 'object' ? response.data : null;
    throw new ApiError(response.status, problem as Problem | null);
  }
  return response.data as Extract<R, { status: SuccessStatus }>['data'];
}

/** Yanıtı okur; 2xx değilse `ApiError` fırlatır. Orval üretilen tiplerde `T` = `{ data, status, headers }`. */
export async function toApiResponse<T>(response: Response): Promise<T> {
  const text = response.status === 204 ? '' : await response.text();
  let body: unknown;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = undefined;
    }
  }
  if (!response.ok) {
    const problem = body && typeof body === 'object' ? (body as Problem) : null;
    throw new ApiError(response.status, problem);
  }
  return { data: body, status: response.status, headers: response.headers } as T;
}
