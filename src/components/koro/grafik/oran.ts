/**
 * Çubuk boyu (koro-design `site/AGENTS.md` "Oranlar"): satır içi `style` CSP'ye takılır, dinamik `w-[N%]` Tailwind'de
 * üretilmez. Bu yüzden genişlik `globals.css`'teki 101 sabit sınıftan biridir (`koro-oran-0` … `koro-oran-100`; sınıf
 * yalnız `--oran: N%` atar, çubuk `w-(--oran)` ya da `flex-[0_1_var(--oran)]` ile okur). Buradaki yuvarlama yalnız
 * görseldir: gösterilen sayı Go'nunkidir, değişmez.
 */
export type OranSinifi = `koro-oran-${number}`;

/** Eşik altı çubuğun sabit boyu (prototip `koro-oran-4` + taralı en az 18 px): sayı yok, çubuk yalnız "var" der. */
export const ESIK_ALTI_ORANI: OranSinifi = 'koro-oran-4';

/** `pay / payda` → tam sayı yüzde (0–100). Sıfırdan büyük değer en az %1 çizilir (görünmez kalmasın). */
export function oranYuzdesi(pay: number, payda: number): number {
  if (!(payda > 0) || !(pay > 0)) return 0;
  const yuzde = Math.round((pay / payda) * 100);
  return Math.min(100, Math.max(1, yuzde));
}

export const oranSinifi = (pay: number, payda: number): OranSinifi =>
  `koro-oran-${oranYuzdesi(pay, payda)}`;
