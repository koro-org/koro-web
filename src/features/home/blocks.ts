/** Ana sayfa bölümlerinin boyu (üniversite ve kulüp: dört sütunlu ızgarada iki satır). */
export const HOME_LIST_SIZE = 8;
/** "Bu hafta" şeridindeki en çok kart (AS §4.1: 8–12). */
export const HOME_WEEK_SIZE = 12;

/**
 * Kategori kutuları (AS §4.1: 8 kutu). Değerler Go'nun etkinlik kategorileridir (`listEvents` `category`); "Diğer" ve
 * "Gönüllülük" listede kalır, ana sayfada yok. Sıra öğrencinin en çok aradığından (kariyer) başlar.
 */
export const HOME_CATEGORIES = [
  'career',
  'workshop',
  'talk',
  'competition',
  'social',
  'culture',
  'sports',
  'trip',
] as const;
