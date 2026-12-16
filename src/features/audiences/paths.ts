/**
 * "Kulüpler, şirketler, üniversiteler için" sayfaları (koro-design S1 B34; WEB-112). Prototipte rota yoktu; adres menü
 * adını izler (Türkçe, kısa, yol segmenti; sektörde "X için" sayfaları `/for-clubs` biçiminde ayrı yoldur). Altbilgi
 * ve site haritası bu sabitleri kullanır.
 */
export const FOR_CLUBS_PATH = '/kulupler-icin';
export const FOR_COMPANIES_PATH = '/sirketler-icin';
export const FOR_UNIVERSITIES_PATH = '/universiteler-icin';

export const AUDIENCE_PATHS = {
  club: FOR_CLUBS_PATH,
  company: FOR_COMPANIES_PATH,
  university: FOR_UNIVERSITIES_PATH,
} as const;
export type Audience = keyof typeof AUDIENCE_PATHS;
