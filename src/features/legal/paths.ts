import { ListCurrentNoticesAudience } from '@/lib/api/generated/model';

/** Herkese açık hukuki metin türleri (WEB-073); rıza metni kendi akışında kalır. */
export type LegalKind = 'privacy_notice' | 'terms_of_use';

/**
 * Oturumsuz okunan yollar (dil öneksiz). Oturumlu `/ayarlar/kullanim-kosullari` (`TERMS_PATH`) kabul durumunu da
 * gösterir ve korumalıdır; altbilgi, kayıt formu ve mağaza adresleri bu yolları kullanır.
 */
export const LEGAL_PATHS = {
  privacy_notice: '/aydinlatma-metni',
  terms_of_use: '/kullanim-kosullari',
} as const satisfies Record<LegalKind, string>;

const AUDIENCE_PARAM = 'kitle';

/** Kitleye özel görünüm `?kitle=`: kayıt formu seçilen kişiliğin gördüğü metne bağlanır; varsayılan `all` sorgusuz. */
export function legalPath(
  kind: LegalKind,
  audience: ListCurrentNoticesAudience = ListCurrentNoticesAudience.all,
): string {
  const path = LEGAL_PATHS[kind];
  return audience === ListCurrentNoticesAudience.all
    ? path
    : `${path}?${AUDIENCE_PARAM}=${audience}`;
}

/** Adresteki kitle: bilinmeyen ya da çoklu değer `all` olur (Go'ya geçersiz değer gitmez). */
export function readAudience(searchParams: {
  [AUDIENCE_PARAM]?: string | string[];
}): ListCurrentNoticesAudience {
  const value = searchParams[AUDIENCE_PARAM];
  return Object.values(ListCurrentNoticesAudience).find((a) => a === value) ?? 'all';
}
