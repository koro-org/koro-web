/**
 * Yüzdeyi oran sınıfına çevirir (WEB-107; `globals.css` `koro-oran-0` … `koro-oran-100`): veriden gelen doluluk ve
 * çubuk genişliği satır içi stil olmadan (CSP). Sınıf `--oran`'ı atar; öğe `w-(--oran)` ya da `basis-(--oran)` ile
 * okur. 0–100 aralığına sıkıştırır ve tam sayıya yuvarlar: görsel yuvarlamadır, gösterilen sayıya (eşik, "en az N")
 * dokunmaz. Sayı değilse 0.
 */
export function oranSinifi(yuzde: number): `koro-oran-${number}` {
  const n = Number.isFinite(yuzde) ? Math.min(100, Math.max(0, Math.round(yuzde))) : 0;
  return `koro-oran-${n}`;
}
