import { isUuid } from '@/lib/ids';
import { COMPANY_PANEL_PATH, CONVERSATIONS_PATH, orgPanelPaths, SECURITY_PATH } from '@/lib/routes';

/**
 * Koşul kapısının muaf ekranları (T-404, BE-162b; saf, birim testli). Go konuşmayı kapat / sessize al / aç
 * eylemlerini kullanım koşulları kabulünden muaf tutar (iki yüzeyde; Q-20 ilkesi: kişi iletişimi durdurmak için yeni
 * koşulu kabul etmek zorunda değildir). Bu yüzden `TermsGate` konuşma listesi ve konuşma ekranlarını kabul ekranıyla
 * örtmez; ekranda bir not durur. Gönder, okundu işareti ve şikâyet Go'da kapıda kalır (403 → ortak kabul diyaloğu).
 * Liste dışında hiçbir yol muaf değildir; karar Go'nun, burada yalnız gösterim.
 */
const SEGMENT = '[^/]+';

const COMPANY_CONVERSATIONS = new RegExp(
  `^${COMPANY_PANEL_PATH}/(${SEGMENT})/konusmalar(?:/(${SEGMENT}))?$`,
);
const STUDENT_CONVERSATIONS = new RegExp(`^${CONVERSATIONS_PATH}(?:/(${SEGMENT}))?$`);
const COMPANY_AREA = new RegExp(`^${COMPANY_PANEL_PATH}/(${SEGMENT})(?:/|$)`);
const ADMIN_AREA = /^\/admin(?:\/|$)/;

const uuidOrAbsent = (value: string | undefined) => value === undefined || isUuid(value);

/** Yol (dil öneki olmadan, `usePathname`) kapıdan muaf bir konuşma ekranı mı? */
export function isTermsExemptPath(pathname: string): boolean {
  const company = COMPANY_CONVERSATIONS.exec(pathname);
  if (company) return isUuid(company[1]!) && uuidOrAbsent(company[2]);
  const student = STUDENT_CONVERSATIONS.exec(pathname);
  return student !== null && uuidOrAbsent(student[1]);
}

/**
 * Kabul ekranından muaf konuşmalara bağlantı: şirket panelinde o şirketin konuşmaları, yönetim panelinde yok, diğer
 * oturumlu alanlarda öğrencinin konuşmaları.
 */
export function termsExemptHref(pathname: string): string | undefined {
  if (ADMIN_AREA.test(pathname)) return undefined;
  const company = COMPANY_AREA.exec(pathname);
  if (company) {
    return isUuid(company[1]!)
      ? orgPanelPaths('company', company[1]!).company.conversations
      : undefined;
  }
  return CONVERSATIONS_PATH;
}

/**
 * Kabul ekranının altında açık kalan bölüm (WEB-067, BE-178): Go telefon/SMS uçlarını (numara ekle/doğrula/değiştir/
 * kaldır, SMS ile iki adımlı giriş) koşul kapısından muaf tutar (`x-koro-terms-gate: exempt`; kullanıcı kararı). Bu
 * yüzden güvenlik ayarları sayfasında kabul ekranı yalnız o bölümü (`PhoneSection`) de gösterir; sayfanın geri kalanı
 * (MFA, oturumlar, güvenlik olayları) kabul ekranının arkasında kalır. Karar istemcide yoldan, bölümü sunucu kurar
 * (`TermsGate`).
 */
export type TermsExemptSection = 'securityPhone';

export function termsExemptSection(pathname: string): TermsExemptSection | undefined {
  return pathname === SECURITY_PATH ? 'securityPhone' : undefined;
}
