import { INSTAGRAM_DELETION_PATH, INSTAGRAM_RETURN_PATH } from '../../lib/routes';
import { instagramDeletionHash } from './deletion-address';
import { instagramReturnHash } from './return-address';

/**
 * Instagram'ın `?code=…` ile açtığı iki sabit sayfanın (onaydan dönüş, veri silme açıklaması; WEB-152) ortak adres
 * kuralları. Proxy ve next.config okur: göreli içe aktarma.
 */
const HASH_OF: Readonly<Record<string, (search: URLSearchParams) => string>> = {
  [INSTAGRAM_RETURN_PATH]: instagramReturnHash,
  [INSTAGRAM_DELETION_PATH]: instagramDeletionHash,
};

/** Dil öneksiz yolun sorgusundan adres parçası; başka yolda ya da taşınacak değer yoksa `''`. */
export function instagramQueryHash(path: string, search: URLSearchParams): string {
  return Object.hasOwn(HASH_OF, path) ? HASH_OF[path]!(search) : '';
}

export const INSTAGRAM_PAGE_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
} as const;

/** next.config `headers()`: genel güvenlik başlıklarından sonra gelir, `Referrer-Policy`'yi ezer (WEB-037 kalıbı). */
export const INSTAGRAM_HEADER_RULES = Object.keys(HASH_OF).map((path) => ({
  source: `/:locale?${path}`,
  headers: Object.entries(INSTAGRAM_PAGE_HEADERS).map(([key, value]) => ({ key, value })),
}));

/** `next dev` istek logunun yazmadığı adresler (üretim sunucusu istek logu tutmaz). */
export const INSTAGRAM_LOG_IGNORE: RegExp[] = Object.keys(HASH_OF).map(
  (path) => new RegExp(`${path}/?\\?`),
);
