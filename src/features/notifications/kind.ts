/**
 * Bildirim türü (`NotificationDTO.kind`, Go'nun şablon kimliği) üzerine yalnız gösterim kararları. Başlık ve gövde
 * Go'dan hazır gelir; istemci metin üretmez.
 */
const SECURITY_KIND_PREFIX = 'identity.security_';

/** Hesap güvenliği bildirimi (BE-205: giriş, parola, iki adımlı doğrulama, telefon, oturumlar). */
export function isSecurityNotification(kind: string): boolean {
  return kind.startsWith(SECURITY_KIND_PREFIX);
}
