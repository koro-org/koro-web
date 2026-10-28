import { problemCatalog, type ProblemCode } from './generated/problem-codes';

/**
 * Next route handler'larının RFC 9457 hata yanıtı (Go ile aynı biçim: `type` URN'si, `title`, `status`, `code`).
 * Yalnız katalogdaki kodlar (`api/problems.json`); durum ve başlık verilmezse katalogdan. `detail` yazılmaz: yanıt sır,
 * imza, gövde ya da yoldaki belirteç gibi istek içeriği taşımaz. Yanıt önbelleğe girmez.
 */
export function problemResponse(
  code: ProblemCode,
  { status, title, headers }: { status?: number; title?: string; headers?: HeadersInit } = {},
): Response {
  const entry = problemCatalog.find((p) => p.code === code)!;
  const resolved = status ?? entry.status;
  const out = new Headers(headers);
  out.set('Content-Type', 'application/problem+json');
  out.set('Cache-Control', 'no-store');
  return Response.json(
    { type: `urn:koro:problem:${code}`, title: title ?? entry.title, status: resolved, code },
    { status: resolved, headers: out },
  );
}
