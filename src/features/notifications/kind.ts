/**
 * Bildirim türü (`NotificationDTO.kind`, Go'nun şablon kimliği) üzerine yalnız gösterim kararları. Başlık ve gövde
 * Go'dan hazır gelir; istemci metin üretmez.
 */
const SECURITY_KIND_PREFIX = 'identity.security_';

/** Hesap güvenliği bildirimi (BE-205: giriş, parola, iki adımlı doğrulama, telefon, oturumlar). */
export function isSecurityNotification(kind: string): boolean {
  return kind.startsWith(SECURITY_KIND_PREFIX);
}

/**
 * Kulübün toplanan etkinlik önerileri hazır (BE-210, kulüp sahiplenilince; yalnız uygulama içi). Go bağlantısı genel
 * org yolu (`/orgs/{org_id}` = `OrgLink`); web bu türde kulüp panelinin "Etkinlik önerileri" sayfasına götürür
 * (`notificationHref`, WEB-092).
 */
export const INGEST_SUGGESTIONS_KIND = 'ingest.suggestions_ready';

/**
 * Şirketin izleme bildirimleri (BE-288: `pipeline.event_cancelled`, `pipeline.event_rescheduled`, `pipeline.due_steps`;
 * yalnız uygulama içi). Go bağlantısı genel org yolu; web kaydı `data.item_id`'den, sabah özetini izlenenler listesinden
 * açar (`notificationHref`, WEB-188).
 */
export const PIPELINE_KIND_PREFIX = 'pipeline.';
export const PIPELINE_DUE_KIND = 'pipeline.due_steps';

/**
 * İş birliği talebi bildirimleri (BE-289: `messaging.club_inquiry_received|accepted|declined|message`). Go bağlantısı
 * genel org yolu; web talebi `data.club_inquiry_id`'den okurun tarafındaki ekranda açar (`notificationHref`, WEB-189).
 */
export const CLUB_INQUIRY_KIND_PREFIX = 'messaging.club_inquiry_';
