import { INSTAGRAM_LOG_IGNORE } from '../features/instagram/proxy-rules';
import { UNSUBSCRIBE_LOG_IGNORE } from '../features/unsubscribe/link';
import { SENSITIVE_QUERY_LOG_IGNORE } from './security/sensitive-query';

/**
 * `next dev` istek logunun yazmadığı adresler, tek liste (next.config `logging.incomingRequests.ignore`; Next ham
 * istek adresini dener). Üretim sunucusu istek logu tutmaz; hata takibi yolu ve sorguyu ayrıca maskeler.
 * - abonelikten çıkma belirteci yolda (WEB-037),
 * - hassas adlı sorgu parametresi (`?password=…`, `&email=…`; WEB-051, proxy bunları 303 ile temizler).
 * - Instagram'ın `?code=…` ile açtığı iki sayfa (WEB-152, proxy adres parçasına taşır).
 * Göreli içe aktarma: next.config de okur.
 */
export const REQUEST_LOG_IGNORE: RegExp[] = [
  ...UNSUBSCRIBE_LOG_IGNORE,
  ...SENSITIVE_QUERY_LOG_IGNORE,
  ...INSTAGRAM_LOG_IGNORE,
];
