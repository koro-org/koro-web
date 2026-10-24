import { connection } from 'next/server';

import { isDraining } from '@/lib/shutdown';

/**
 * Canlılık ucu (koro-infra: Swarm healthcheck + Traefik sağlık denetimi). Yalnız Next sürecinin istek
 * işleyebildiğini söyler; Go'ya ya da başka bağımlılığa bakmaz (Go düşünce web yeniden başlatılmasın).
 * Kapanış başlayınca 503 (Traefik görevi dengeleyiciden çıkarır; `src/lib/shutdown.ts`).
 * Dil öneki ve CSP proxy'si bu yola uygulanmaz (`src/proxy.ts` matcher).
 */
export async function GET(): Promise<Response> {
  await connection(); // her istekte çalışsın, önbelleğe/prerender'a girmesin
  const draining = isDraining();
  return Response.json(
    { status: draining ? 'draining' : 'ok' },
    { status: draining ? 503 : 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
