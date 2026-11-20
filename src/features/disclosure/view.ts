import type { ServerEnv } from '@/lib/env';
import { SECURITY_POLICY_PATH } from '@/lib/security-txt';

/** Sorumlu ifşa sayfasının yolu (dil öneksiz; WEB-079). security.txt `Policy` alanıyla aynı sabit. */
export const DISCLOSURE_PATH = SECURITY_POLICY_PATH;

/** Bildirim kanalı: `mailto:` adresi ya da `https:` form/sayfa adresi (security.txt `Contact` ile aynı değer). */
export type DisclosureContact = { kind: 'email' | 'url'; href: string; label: string };

export type DisclosureView = {
  /** Ayarlanmamışsa `undefined`: sayfa boş durum gösterir, dizine girmez, site haritasında yer almaz. */
  contact?: DisclosureContact;
  /** Ayrıca yayımlanmış dış politika (`KORO_SECURITY_POLICY_URL`); yoksa `undefined`. */
  policyUrl?: string;
};

/**
 * Sayfanın ayardan gelen kısmı. Tek kaynak security.txt ile aynı `KORO_SECURITY_CONTACT` (env şeması onu RFC 9116
 * `Contact` biçimine çevirmiş: `mailto:` ya da `https:`). Saf; env enjekte edilir.
 */
export function disclosureView(
  env: Pick<ServerEnv, 'KORO_SECURITY_CONTACT' | 'KORO_SECURITY_POLICY_URL'>,
): DisclosureView {
  return {
    contact: toContact(env.KORO_SECURITY_CONTACT),
    policyUrl: env.KORO_SECURITY_POLICY_URL || undefined,
  };
}

export function toContact(value: string | undefined): DisclosureContact | undefined {
  if (!value) return undefined;
  if (value.startsWith('mailto:')) {
    return { kind: 'email', href: value, label: value.slice('mailto:'.length) };
  }
  return { kind: 'url', href: value, label: value };
}
