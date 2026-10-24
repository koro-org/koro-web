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
  errors?: { location?: string; message?: string; value?: unknown }[];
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
