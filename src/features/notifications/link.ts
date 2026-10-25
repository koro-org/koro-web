import { CLUB_CLAIMS_PATH, myRegistrationPath } from '@/lib/routes';

/**
 * Bildirimin `link_path`'i Go'nun istemciden bağımsız uygulama yoludur (ör. `/events/<id>/registrations/<id>`;
 * mobil de aynısını kullanır). Web karşılığı bilinen yollar Türkçe sayfalara çevrilir; bilinmeyen yol bağlantı olmaz
 * (bildirim metni yine görünür). Kimlikler UUID biçiminde olmalı; başka hiçbir şey geçmez (açık yönlendirme yok).
 */
const ID = '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})';

const RULES: readonly [RegExp, (m: RegExpExecArray) => string | undefined][] = [
  [
    new RegExp(`^/events/${ID}/registrations/${ID}$`),
    (m) => (m[2] ? myRegistrationPath(m[2]) : undefined),
  ],
  [/^\/me\/club-claims$/, () => CLUB_CLAIMS_PATH],
];

export function notificationHref(linkPath: string | undefined): string | undefined {
  if (!linkPath) return undefined;
  for (const [pattern, build] of RULES) {
    const match = pattern.exec(linkPath);
    if (match) return build(match);
  }
  return undefined;
}
