/**
 * `lhci autorun` sonucunu ayırır (OPS-047): ölçülemeyen koşu, bütçe aşımı gibi görünmesin.
 *
 * Yeniden ölçüm burada yok: LHCI ölçemediği koşuyu kendisi en çok iki kez daha dener (`runUntilSuccess`), eşikleri
 * bütün ölçümler bitince bir kez değerlendirir. Bu yüzden buraya gelen her hata kesindir ve işi kırar.
 */
export type LhciOutcome =
  | { kind: 'passed' }
  | { kind: 'budget' }
  | { kind: 'not-measured'; code: string }
  | { kind: 'unknown' };

/** `lhci autorun`'ın eşik (assert) hatasında yazdığı satır. */
const ASSERT_FAILED = 'assert command failed';
/** Ölçülemeyen koşunun raporu: `"runtimeError": { "code": "NO_NAVSTART", … }`. */
const RUNTIME_ERROR = /"runtimeError":\s*\{\s*"code":\s*"([A-Z0-9_]+)"/;

export function lhciOutcome(exitCode: number | null, output: string): LhciOutcome {
  if (exitCode === 0) return { kind: 'passed' };
  // Önce bütçe: ikisi birden varsa aşım araç hatasının arkasına saklanmaz.
  if (output.includes(ASSERT_FAILED)) return { kind: 'budget' };
  const code = RUNTIME_ERROR.exec(output)?.[1];
  return code ? { kind: 'not-measured', code } : { kind: 'unknown' };
}

/** İşi kıran ileti; yalnız başarıda `null`. */
export function failureMessage(outcome: LhciOutcome): string | null {
  switch (outcome.kind) {
    case 'passed':
      return null;
    case 'budget':
      return 'Lighthouse bütçesi aşıldı (yeniden denenmez)';
    case 'not-measured':
      return `Lighthouse sayfayı ölçemedi (${outcome.code}, 3 deneme): araç hatası, bütçe aşımı değil`;
    case 'unknown':
      return 'Lighthouse koşusu bilinmeyen bir hatayla bitti (günlüğe bakın)';
  }
}
