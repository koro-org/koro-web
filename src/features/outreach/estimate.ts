import { problemCodes } from '@/lib/api/generated/problem-codes';
import type { AudienceCountDTO, SegmentDefinitionDTO } from '@/lib/api/generated/model';
import type { HasKey } from '@/lib/api/problems';

/**
 * Kitle sayıları (Seviye 0, 04 §V.2; WEB-011). Saf; birim testli. Go yalnız **yayımlanmış tahmini** verir: 10'un
 * altında sayı yoktur (`count: null`, `below_threshold`), üstünde aşağı yuvarlanmıştır. Arayüz sayıyı hesaplamaz,
 * yuvarlamaz, alt sınır uydurmaz; yalnız "10'dan az" ile "en az N" arasında metin seçer.
 */
export type EstimateText =
  { key: 'belowThreshold' } | { key: 'atLeast'; count: number } | { key: 'unknown' };

export function audienceEstimate(estimate: AudienceCountDTO | undefined): EstimateText {
  if (!estimate) return { key: 'unknown' };
  if (estimate.below_threshold || estimate.count === null) return { key: 'belowThreshold' };
  return { key: 'atLeast', count: estimate.count };
}

/** Dağıtım sayıları: `null` = 10'dan az ya da dağıtım henüz koşmadı (Go ikisini ayırt ettirmez). */
export function dispatchCount(value: number | null): EstimateText {
  return value === null ? { key: 'unknown' } : { key: 'atLeast', count: value };
}

/**
 * Kulübün hedefleyebildiği tek kitle: kendi üyeleri (`club = [kulüp]`; 03 k16, Go `checkScope`). Başka boyut Go'da
 * 422 `outreach.target_out_of_scope` olur; şirketin tanım düzenleyicisi `features/segments/definition.ts` (WEB-046).
 */
export function clubMembersDefinition(orgId: string): SegmentDefinitionDTO {
  return { club: [orgId] };
}

/** Tanım yalnız bu kulübün üyeleri mi (liste özetinde "kulübün üyeleri" demek için). */
export function isClubMembers(definition: SegmentDefinitionDTO, orgId: string): boolean {
  const others =
    (definition.uni?.length ?? 0) +
    (definition.dept?.length ?? 0) +
    (definition.event?.length ?? 0);
  return (
    others + (definition.year?.length ?? 0) === 0 &&
    definition.club?.length === 1 &&
    definition.club[0] === orgId
  );
}

/**
 * Dağıtımın neden gönderilmediği (`failure_reason`, Go'nun sorun kodu; olası değerler sözleşmenin
 * `x-koro-failure-reasons` listesi → `FAILURE_REASONS`, hepsi problems.json'da, BE-127). Metin `errors.<kod>` çevirisi;
 * çevirisi olmayan ya da yeni kod genel metne düşer (kod uydurulmaz).
 */
export function failureReasonKey(code: string | undefined, has: HasKey): string | undefined {
  if (!code) return undefined;
  if (problemCodes.has(code) && has(`errors.${code}`)) return `errors.${code}`;
  return 'outreach.failureReasons.unknown';
}
