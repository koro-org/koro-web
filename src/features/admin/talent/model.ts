import { z } from 'zod';

import type {
  CreateConfigVersionInputBody,
  TalentConfigDTO,
  TalentConfigVersionDTO,
  TalentSignalDTO,
} from '@/lib/api/generated/model';
import { CreateTalentConfigVersionBody } from '@/lib/api/generated/zod/talent/talent.zod';
import { ApiError } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';

import { breakGlassHeaders, breakGlassSchema } from '../break-glass';

/**
 * Talent denetçisi yüzeyi (03 §5.12, 04 §2.12, BE-052; WEB-018; saf, birim testli). Platform yapılandırması
 * `talent.auditor_api_enabled` kapalıyken bütün uçlar oturumlu herkese **404** döner (kayıtlı ama kapalı, Y1); açıkken
 * yalnız talent denetçisi (MFA'lı oturum; platform yöneticisi asla) erişir. Her çağrı `X-Koro-Access-Reason`
 * gerekçesi ister (10–500 karakter; denetim kaydına aynı adla yazılır; yalnız varlığı görünür, kişiye gösterilmez).
 * Sıra Go'da: bayrak (404) → yetki (403) → gerekçe (422) → yeniden doğrulama → veri. Yanıtlar ad/e-posta taşımaz.
 *
 * Gerekçe bir HTTP başlığıdır: break-glass ile aynı normalleştirme ve uzunluk kuralı (`breakGlassSchema`), başlık
 * `breakGlassHeaders` ile RFC 8187 UTF-8 olarak kurulur (tek yer; Türkçe korunur). Bir okumadan sonraki yazmalar (nötrleme, ters kayıt, yeni sürüm) aynı
 * erişim gerekçesini taşır; yazmanın kendi gerekçesi gövdededir (`note` / `reason`).
 */
export const talentReasonField = () => breakGlassSchema().shape.reason;

export function talentHeaders(reason: string | undefined): Record<string, string> {
  return breakGlassHeaders({ reason });
}

/** Okuma uçlarında 404 = denetçi uçları kapalı (bayrak). Kimlikli yazmada 404 kayıt yok da olabilir. */
export function isTalentClosed(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

/** Ters kaydı olan ya da kendisi ters kayıt olan satır yeniden ters çevrilemez (Go 409; düğme gizlenir). */
export function reversibleRows(signals: readonly TalentSignalDTO[]): Set<string> {
  const reversed = new Set(signals.flatMap((s) => (s.reversal_of ? [s.reversal_of] : [])));
  return new Set(
    signals
      .filter((s) => !s.reversal_of && !reversed.has(s.point_event_id))
      .map((s) => s.point_event_id),
  );
}

// ---- yapılandırma sürümü formu

export const TALENT_CATEGORIES = [
  'participation',
  'intent',
  'profile',
  'community',
  'engagement',
] as const;
export const BAND_ROWS = 3;

const int = blankAsUndefined(z.coerce.number().int().optional());
const requiredInt = z.string().min(1).transform(Number).pipe(z.number().int());

const signalSchema = z.object({
  base_points_cp: requiredInt,
  daily_cap_cp: int,
  weekly_cap_cp: int,
  half_life_days: int,
  enabled: z.boolean(),
});

const bandSchema = z.object({ min_pct_bp: int, mult_bp: int });

export const configFormSchema = z.object({
  shrink_k: requiredInt,
  cohort_min: requiredInt,
  lookback_days: requiredInt,
  min_account_age_days_for_likes: int,
  min_event_confirmed: int,
  min_event_distinct_checkins: int,
  caps: z.object(
    Object.fromEntries(TALENT_CATEGORIES.map((c) => [c, requiredInt])) as Record<
      (typeof TALENT_CATEGORIES)[number],
      typeof requiredInt
    >,
  ),
  bands: z.array(bandSchema).length(BAND_ROWS),
  signals: z.record(z.string(), signalSchema),
  notes: blankAsUndefined(CreateTalentConfigVersionBody.shape.notes),
});

export type ConfigFormInput = z.input<typeof configFormSchema>;
export type ConfigFormOutput = z.output<typeof configFormSchema>;

const text = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v));

/** Yürürlükteki sürüm → form değerleri (ilk sürümden önce params boş; sinyaller her zaman katalogdan). */
export function configDefaults(config: TalentConfigDTO): ConfigFormInput {
  const active = config.active_version as TalentConfigVersionDTO | null;
  const p = active?.params;
  const caps = (p?.category_caps_cp ?? {}) as Record<string, number | undefined>;
  return {
    shrink_k: text(p?.shrink_k),
    cohort_min: text(p?.cohort_min),
    lookback_days: text(p?.lookback_days),
    min_account_age_days_for_likes: text(p?.min_account_age_days_for_likes),
    min_event_confirmed: text(p?.min_event_confirmed),
    min_event_distinct_checkins: text(p?.min_event_distinct_checkins),
    caps: Object.fromEntries(TALENT_CATEGORIES.map((c) => [c, text(caps[c])])) as Record<
      (typeof TALENT_CATEGORIES)[number],
      string
    >,
    bands: Array.from({ length: BAND_ROWS }, (_, i) => {
      const rule = p?.bands.find((b) => b.band === i + 1);
      return { min_pct_bp: text(rule?.min_pct_bp), mult_bp: text(rule?.mult_bp) };
    }),
    signals: Object.fromEntries(
      config.signal_defs.map((s) => [
        s.code,
        {
          base_points_cp: String(s.base_points_cp),
          daily_cap_cp: text(s.daily_cap_cp),
          weekly_cap_cp: text(s.weekly_cap_cp),
          half_life_days: text(s.half_life_days),
          enabled: s.enabled,
        },
      ]),
    ),
    notes: '',
  };
}

/**
 * Form → `createTalentConfigVersion` gövdesi (kanıt hariç). `params` her zaman tam gönderilir (Go hepsini zorunlu
 * ister); bant satırlarından doldurulanlar sırayla 1, 2, 3 numaralanır. Sinyal tanımı yalnız değiştirilmişse ve
 * **bütün olarak** gönderilir (Go kod başına tanımı değiştirir, diğerleri kalır); boş tavan/yarı ömür = yok.
 */
export function configBody(
  values: ConfigFormOutput,
  changedSignals: readonly string[],
): Omit<CreateConfigVersionInputBody, 'reauth'> {
  const bands = values.bands
    .filter((b) => b.min_pct_bp !== undefined || b.mult_bp !== undefined)
    .map((b, i) => ({ band: i + 1, min_pct_bp: b.min_pct_bp ?? 0, mult_bp: b.mult_bp ?? 0 }));
  const optional = (name: string, v: number | undefined) => (v === undefined ? {} : { [name]: v });
  return {
    params: {
      shrink_k: values.shrink_k,
      cohort_min: values.cohort_min,
      lookback_days: values.lookback_days,
      ...optional('min_account_age_days_for_likes', values.min_account_age_days_for_likes),
      ...optional('min_event_confirmed', values.min_event_confirmed),
      ...optional('min_event_distinct_checkins', values.min_event_distinct_checkins),
      category_caps_cp: { ...values.caps },
      bands,
    },
    signal_defs: changedSignals.flatMap((code) => {
      const s = values.signals[code];
      if (!s) return [];
      return [
        {
          code,
          base_points_cp: s.base_points_cp,
          enabled: s.enabled,
          ...optional('daily_cap_cp', s.daily_cap_cp),
          ...optional('weekly_cap_cp', s.weekly_cap_cp),
          ...optional('half_life_days', s.half_life_days),
        },
      ];
    }),
    ...(values.notes ? { notes: values.notes } : {}),
  };
}
