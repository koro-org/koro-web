/**
 * Hero'nun sayı satırı yuvası (AS §4.1: "[N] etkinlik · [M] kulüp · [K] üniversite"). Sayılar yalnız Go'nun public
 * özetinden okunur (BE-232 `GET /public/summary`); uç sözleşmeye girmeden satır çizilmez, sayı uydurulmaz. Uç gelince
 * `features/home/data.ts`'e önbellekli bir yükleyici (`publicFetch`, kısa ömür) eklenir, bu bileşen onu okur ve
 * `home.stats` metniyle tek satır çizer; okunamazsa yine satır yok.
 */
export function HomeStats() {
  return null;
}
