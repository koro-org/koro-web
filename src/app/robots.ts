import type { MetadataRoute } from 'next';
import { connection } from 'next/server';

import { routing } from '@/i18n/routing';
import { serverEnv } from '@/lib/env';
import {
  AUTH_PATHS,
  INSTAGRAM_DELETION_PATH,
  PROTECTED_PREFIXES,
  UNSUBSCRIBE_PATH,
} from '@/lib/routes';

/**
 * Korumalı gruplar, giriş sayfaları ve abonelikten çıkma bağlantıları (WEB-037) taranmaz (öğrenci profilleri her
 * zaman noindex; teknik rapor §4.3).
 * Staging/preview: `KORO_NOINDEX=true` → tamamen kapalı. Env çalışma zamanında okunur (tek imaj, çok ortam).
 *
 * robots.txt kuralı yol **önekidir** (RFC 9309 §2.2.2): çıplak `Disallow: /kulup` public `/kulupler`'i,
 * `/sirket` `/sirketler`'i, `/universite` `/universiteler`'i de kapatır (WEB-082, Lighthouse "is-crawlable").
 * Bu yüzden her yol iki kuralla yazılır: tam yol (`$` sonu, §2.2.3) ve alt ağaç (`/` ile).
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  await connection();
  const env = serverEnv();
  if (env.KORO_NOINDEX) return { rules: { userAgent: '*', disallow: '/' } };

  const prefixes = [
    '',
    ...routing.locales.filter((l) => l !== routing.defaultLocale).map((l) => `/${l}`),
  ];
  const privatePaths = [
    ...PROTECTED_PREFIXES,
    ...AUTH_PATHS,
    UNSUBSCRIBE_PATH,
    INSTAGRAM_DELETION_PATH,
  ];
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: prefixes.flatMap((p) =>
        privatePaths.flatMap((path) => disallowRules(`${p}${path}`)),
      ),
    },
    sitemap: new URL('/sitemap.xml', env.KORO_PUBLIC_SITE_URL).toString(),
  };
}

/** Yalnız yolun kendisini ve alt ağacını kapatan kurallar; adı onunla başlayan kardeş yolu kapatmaz. */
function disallowRules(path: string): string[] {
  return [`${path}$`, `${path}/`];
}
