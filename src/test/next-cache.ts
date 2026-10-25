import { vi } from 'vitest';

/**
 * `next/cache` taklidi: "use cache" yönergesi testte etkisizdir; `cacheTag`/`cacheLife` çağrıları kaydedilir.
 * Kullanım: `vi.mock('next/cache', async () => (await import('@/test/next-cache')).nextCacheMock);`
 */
export const cacheCalls = { tags: [] as string[], life: [] as unknown[] };

export const nextCacheMock = {
  cacheTag: vi.fn((...tags: string[]) => {
    cacheCalls.tags.push(...tags);
  }),
  cacheLife: vi.fn((profile: unknown) => {
    cacheCalls.life.push(profile);
  }),
};

export function resetCacheCalls() {
  cacheCalls.tags.length = 0;
  cacheCalls.life.length = 0;
}

/** `notFound()` / `redirect()` fırlattığı hatanın `digest`'i (`NEXT_HTTP_ERROR_FALLBACK;404`, `NEXT_REDIRECT;…`). */
export async function digestOf(promise: Promise<unknown>): Promise<string> {
  const err = (await promise.then(
    () => undefined,
    (e: unknown) => e,
  )) as { digest?: string } | undefined;
  return err?.digest ?? 'resolved';
}
