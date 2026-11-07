import type { ServerEnv } from './env';

/** security.txt'nin yayımlandığı yol (RFC 9116 §3). */
export const SECURITY_TXT_PATH = '/.well-known/security.txt';

/** Site içi sorumlu ifşa sayfası (WEB-079; dil öneksiz). `KORO_SECURITY_POLICY_URL` yoksa `Policy` buraya gösterir. */
export const SECURITY_POLICY_PATH = '/guvenlik';

/**
 * `Expires` ufku: RFC 9116 bir yıldan kısa önerir. Dosya her istekte ortamdan üretildiği için tarih kayan
 * pencere olur; gün başına yuvarlanır (aynı gün aynı içerik, önbellek dostu).
 */
export const SECURITY_TXT_TTL_DAYS = 180;

type SecurityTxtEnv = Pick<
  ServerEnv,
  'KORO_SECURITY_CONTACT' | 'KORO_SECURITY_POLICY_URL' | 'KORO_PUBLIC_SITE_URL'
>;

/**
 * RFC 9116 security.txt gövdesi. `KORO_SECURITY_CONTACT` yoksa `undefined` (dosya yayımlanmaz: yer tutucu iletişim
 * adresi yanlış yere bildirim gönderir). `Policy` ayardaki dış politika, yoksa site içi `/guvenlik` sayfası (WEB-079;
 * iletişim varken o sayfa da iletişimi gösterir). Saf; zaman ve env enjekte edilir.
 */
export function buildSecurityTxt(env: SecurityTxtEnv, now: Date): string | undefined {
  if (!env.KORO_SECURITY_CONTACT) return undefined;
  const day = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const expires = new Date(day + SECURITY_TXT_TTL_DAYS * 86_400_000).toISOString();
  const policy =
    env.KORO_SECURITY_POLICY_URL ??
    new URL(SECURITY_POLICY_PATH, env.KORO_PUBLIC_SITE_URL).toString();
  const lines = [
    `Contact: ${env.KORO_SECURITY_CONTACT}`,
    `Expires: ${expires}`,
    'Preferred-Languages: tr, en',
    `Canonical: ${new URL(SECURITY_TXT_PATH, env.KORO_PUBLIC_SITE_URL).toString()}`,
    `Policy: ${policy}`,
  ];
  return `${lines.join('\n')}\n`;
}
