import type { RetentionPolicyDTO, UpdatePolicyInputBody } from '@/lib/api/generated/model';

/**
 * Saklama politikalarının gösterim ve güncelleme gövdesi kuralları (WEB-018; 02 §16.2, §24.2; 03 §5.22
 * `kvkk.retention_policy.update`: DPO · yeniden doğrulama; saf, birim testli). İmha Go'nun gece süpürücüsündedir:
 * hukuk onayı olmayan politika yalnız **deneme** koşar (sayar, silmez); onaylı ve etkin politika süresi dolan kaydı
 * yöntemiyle (silme / anonimleştirme / sütun boşaltma / dosya silme) geri alınamaz biçimde işler. Süre ya da yöntem
 * değişince Go onayı düşürür; aynı istekte onay referansıyla yeniden onaylanmadıkça.
 */
export type PolicyState = 'disabled' | 'noSweeper' | 'dryRun' | 'live';

export function policyState(
  p: Pick<RetentionPolicyDTO, 'enabled' | 'sweeper_registered' | 'legal_approved'>,
): PolicyState {
  if (!p.enabled) return 'disabled';
  if (!p.sweeper_registered) return 'noSweeper';
  return p.legal_approved ? 'live' : 'dryRun';
}

/** ISO 8601 süre (Go `ParsePeriod`: yıl, ay, gün, saat) → parçalar; biçim dışıysa `undefined` (ham metin gösterilir). */
export type PeriodParts = { years: number; months: number; days: number; hours: number };

const PERIOD = /^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)D)?(?:T(?:(\d+)H)?)?$/;

export function parsePeriod(iso: string): PeriodParts | undefined {
  const m = PERIOD.exec(iso);
  if (!m || iso === 'P' || iso.endsWith('T')) return undefined;
  const [years, months, days, hours] = m.slice(1).map((v) => Number(v ?? 0)) as [
    number,
    number,
    number,
    number,
  ];
  return { years, months, days, hours };
}

export type PolicyFormValues = {
  period: string;
  method: RetentionPolicyDTO['method'];
  enabled: boolean;
  legal_approved: boolean;
  approved_ref?: string;
};

type Dirty = Partial<Record<keyof PolicyFormValues, unknown>>;

/** Süre/yöntem değişirken "hukuk onaylı" işaretli kaldıysa ya da onay yeni verildiyse: yeni değerler onaylanır. */
export function approvesInRequest(values: PolicyFormValues, dirty: Dirty): boolean {
  return values.legal_approved && Boolean(dirty.period || dirty.method || dirty.legal_approved);
}

/**
 * PATCH gövdesi (kanıt hariç): yalnız değişen alanlar; onay ancak referansıyla gönderilir (`approvesInRequest`).
 * Onay kaldırılırsa yalnız `legal_approved: false`.
 */
export function policyPatch(
  values: PolicyFormValues,
  dirty: Dirty,
): Omit<UpdatePolicyInputBody, 'reauth'> {
  const body: Omit<UpdatePolicyInputBody, 'reauth'> = {};
  if (dirty.period) body.period = values.period;
  if (dirty.method) body.method = values.method;
  if (dirty.enabled) body.enabled = values.enabled;
  if (approvesInRequest(values, dirty)) {
    body.legal_approved = true;
    body.approved_ref = values.approved_ref;
  } else if (dirty.legal_approved) {
    body.legal_approved = false;
  } else if (dirty.approved_ref && values.legal_approved) {
    body.approved_ref = values.approved_ref;
  }
  return body;
}
