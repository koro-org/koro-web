import 'server-only';

import { z } from 'zod';

/**
 * Sunucu tarafı ortam değişkenleri. `NEXT_PUBLIC_*` önekli değişkenler build'e gömülür; **sır ve Go'nun iç
 * adresi asla bu önekle tanımlanmaz** (teknik rapor §4.3). Değerler ilk kullanımda doğrulanır (build sırasında
 * env olmayabilir). Açıklamalar: `.env.example`.
 */
const isProduction = process.env.NODE_ENV === 'production';
const httpUrl = z.url({ protocol: /^https?$/ });
/** Üretimde zorunlu; geliştirmede/testte yerel varsayılan. */
const urlWithDevDefault = (fallback: string) =>
  isProduction ? httpUrl : httpUrl.default(fallback);

const schema = z.object({
  /** Go API'nin iç ağ adresi (ör. http://koro-api:8080). Tarayıcıya gitmez. */
  KORO_API_INTERNAL_URL: urlWithDevDefault('http://localhost:8080'),
  /** Sitenin dışarıdan görünen adresi (sitemap, robots, mutlak bağlantılar). */
  KORO_PUBLIC_SITE_URL: urlWithDevDefault('http://localhost:3000'),
  /** Go → Next yayın webhook'u (POST /api/revalidate) HMAC-SHA256 sırrı; en az 32 karakter. */
  KORO_REVALIDATE_SECRET: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.string().min(32).optional(),
  ),
  /** `true` ise tüm sayfalar noindex (staging/preview). */
  KORO_NOINDEX: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

export type ServerEnv = z.infer<typeof schema>;

let cached: ServerEnv | undefined;

export function serverEnv(): ServerEnv {
  cached ??= schema.parse(process.env);
  return cached;
}

/** Yalnız testlerde: önbelleği sıfırlar. */
export function resetServerEnvForTests() {
  cached = undefined;
}
