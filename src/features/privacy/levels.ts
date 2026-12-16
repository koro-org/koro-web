/**
 * Görünürlük basamakları (koro-design `koro-seviyeler`): toplu sayı · hedefli duyuru · anonim profil · tam profil.
 * Saf yardımcı, `'use client'` modülünün dışında: gizlilik sayfası (sunucu bileşeni) basamağı burada hesaplar.
 */
export type PrivacyLevel = 0 | 1 | 2 | 3;

/**
 * Bulunduğun en yüksek basamak (yalnız gösterim; karar Go'da): etkin bir şirket erişimi varsa tam profil (3), anonim
 * profil keşfe açıksa (2), değilse hedefli duyuru (1). Toplu sayı her öğrenci için geçerli alt basamaktır.
 */
export function privacyLevel(discoverable: boolean, activeGrant: boolean): PrivacyLevel {
  if (activeGrant) return 3;
  return discoverable ? 2 : 1;
}
