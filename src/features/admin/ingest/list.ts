import {
  AdminListSocialOptOutsPlatform,
  AdminRejectInputBodyReason,
} from '@/lib/api/generated/model';
import type {
  AdminListImportedEventsStatus,
  AdminListIngestSourcesHealth,
  AdminListIngestSourcesParams,
  AdminImportedEventDTO,
  IngestMonthDTO,
  IngestRunDTO,
  IngestSourceDTO,
} from '@/lib/api/generated/model';
import { dayKey } from '@/components/koro/dates';
import { STATUS_PARAM } from '@/features/org/list';
import { ADMIN_PATHS } from '@/lib/routes';

/**
 * Otomatik toplama yönetiminin saf kuralları (WEB-092, WEB-101; birim testli). Değerler Go'nun enum'ları, adres
 * parametreleri Türkçe (`features/admin/list.ts` kalıbı); adreste yalnız durum/enum, kimlik (UUID) ve tarih ön ayarı
 * var, kişisel veri yok. Tutar ve sayılar Go'nun: web yalnız biçimler ve karşılaştırır.
 */

/** Seçili kayıt (kuyruk paneli, kaynak yan paneli; 07 §4.5–4.6): yalnız UUID. */
export const SELECTED_PARAM = 'secili';
/** Kategori incelemesi bekleyen kulüpler (değer `1` → `needs_review=true`; `flagParam`). */
export const REVIEW_PARAM = 'inceleme';
/** Kaynak süzgeci (`source_id`, UUID; kaynağın yan panelinden gelir). */
export const SOURCE_PARAM = 'kaynak';
/** Çekimlerin süzgeçleri: sonuç (Go enum'u ya da `basarisiz`), üniversite (UUID), tarih ön ayarı. */
export const OUTCOME_PARAM = 'sonuc';
export const UNIVERSITY_PARAM = 'universite';
export const RUN_DATE_PARAM = 'tarih';
/** Çıkışların platform süzgeci (Go enum'u). */
export const PLATFORM_PARAM = 'platform';

// --- Onay kuyruğu (07 §4.6 KU; Q-82, BE-233) ---

/**
 * Kuyruğun sekmeleri, ekrandaki sırayla. Varsayılan (parametresiz) sekme "Onay bekleyen": eşik altı ya da kuralı tutan
 * kayıtlar (`pending_review`). `promoted` = kulübe aktarıldı (taslağa çevrildi).
 */
export const QUEUE_STATUSES = [
  'pending_review',
  'imported',
  'hidden',
  'promoted',
  'rejected',
] as const satisfies readonly AdminListImportedEventsStatus[];
export type QueueStatus = (typeof QUEUE_STATUSES)[number];
export const DEFAULT_QUEUE_STATUS: QueueStatus = 'pending_review';

/** Hazır ret gerekçeleri (BE-233 `reason`), sözleşme sırasıyla. */
export const REJECT_REASONS = Object.values(AdminRejectInputBodyReason);

/** Kuyruk sekmesinin adresi: diğer süzgeçler (kaynak) korunur, varsayılan sekme parametresiz. */
export function queueTabHref(status: QueueStatus, sourceId?: string) {
  const query: Record<string, string> = {};
  if (status !== DEFAULT_QUEUE_STATUS) query[STATUS_PARAM] = status;
  if (sourceId) query[SOURCE_PARAM] = sourceId;
  return { pathname: ADMIN_PATHS.importedEvents, query };
}

/**
 * Güven düzeyi (yalnız görünüm): ≥ 0,75 yüksek (Q-82 yayın eşiğinin varsayılanı), ≥ 0,5 orta, altı düşük. Eşik Go'nun
 * ayarıdır (`INGEST_PUBLISH_CONFIDENCE`); kuyruğa düşme nedeni her zaman Go'nun `review_reasons`'ı.
 */
export type ConfidenceLevel = 'high' | 'medium' | 'low';
export function confidenceLevel(confidence: number): ConfidenceLevel {
  if (confidence >= 0.75) return 'high';
  if (confidence >= 0.5) return 'medium';
  return 'low';
}

/** Panelin alanları ve kanıtın göstermediği (sarı kenar) alanlar; `starts_at` tarih/saat satırıdır. */
export type EvidenceField = AdminImportedEventDTO['evidence_missing'][number];
export const isMissing = (
  event: Pick<AdminImportedEventDTO, 'evidence_missing'>,
  field: EvidenceField,
) => event.evidence_missing.includes(field);

/**
 * Kayıt üzerindeki karar eylemleri (durumdan; düğmeler ve kısayollar aynı tablodan):
 * - `approve` (A): bekleyen ya da yönetimin reddettiği kayıt yayına (`adminApproveImportedEvent`). Kulübün kendi
 *   reddettiği kayıt (`reject_reason` yok) Go'da 409; düğme çıkmaz.
 * - `reject` (R): yalnız bekleyen kayıt, hazır gerekçeyle.
 * - `hide` (H): yayındaki kayıt gizlenir; `restore` (A) gizli kayıt yayına döner (`adminSetImportedEventStatus`).
 * - `skip` (S): yalnız bekleyende, karar yok, sıradakine geçer.
 */
export type Decision = 'approve' | 'reject' | 'hide' | 'restore';
export function decisionsFor(event: Pick<AdminImportedEventDTO, 'status' | 'reject_reason'>): {
  positive?: 'approve' | 'restore';
  negative?: 'reject' | 'hide';
  skip: boolean;
} {
  switch (event.status) {
    case 'pending_review':
      return { positive: 'approve', negative: 'reject', skip: true };
    case 'imported':
      return { negative: 'hide', skip: false };
    case 'hidden':
      return { positive: 'restore', skip: false };
    case 'rejected':
      return event.reject_reason ? { positive: 'approve', skip: false } : { skip: false };
    default:
      return { skip: false };
  }
}

/** Kararın ardından açılacak kayıt: listede bir sonraki, son kayıtsa bir önceki, liste boşsa yok. */
export function nextAfter(ids: readonly string[], id: string): string | undefined {
  const index = ids.indexOf(id);
  if (index < 0) return ids[0];
  return ids[index + 1] ?? ids[index - 1];
}

/** `J`/`K` gezinmesi: seçim yokken ilk kayıt; uçlarda yerinde kalır. */
export function step(ids: readonly string[], id: string | undefined, delta: 1 | -1) {
  if (ids.length === 0) return undefined;
  const index = id ? ids.indexOf(id) : -1;
  if (index < 0) return ids[0];
  return ids[Math.min(ids.length - 1, Math.max(0, index + delta))];
}

// --- Kaynaklar (07 §4.3 PL; BE-231 `health`) ---

/** Durum sekmeleri: Tümü (parametresiz) · Hata · Sessiz · Duraklatıldı; sağlıklı ayrı sekme değil. */
export const HEALTH_TABS = [
  'failing',
  'silent',
  'paused',
] as const satisfies readonly AdminListIngestSourcesHealth[];
export type HealthTab = (typeof HEALTH_TABS)[number];
export type Health = AdminListIngestSourcesHealth;

/** 4 durumlu çipin tonu (07 Ç-10: sağlıklı = başarı mavisi, sessiz = uyarı, hata = hata, duraklatıldı = nötr). */
export const HEALTH_VARIANT = {
  healthy: 'success',
  silent: 'warning',
  failing: 'destructive',
  paused: 'outline',
} as const satisfies Record<Health, 'success' | 'warning' | 'destructive' | 'outline'>;

/**
 * Hesabın sahibi çıkmış (`paused_reason=optout`, BE-221): çıkış geri alınana kadar Go açmayı 422
 * `ingest.account_opted_out` ile reddeder, bu yüzden Sürdür ve ayarlar gösterilmez. Geri alınınca neden `admin` olur.
 */
export const isOptedOut = (source: Pick<IngestSourceDTO, 'paused_reason'>) =>
  source.paused_reason === 'optout';

/**
 * `youtube.com/@ad`: kanalı yalnız YouTube API'si bulur (BE-270). Anahtar yoksa ya da ad bulunamazsa Go genel
 * `ingest.url_not_allowed` döner; form bu adreste YouTube'a özgü iletiyi gösterir.
 */
export function isYouTubeHandle(value: string): boolean {
  const url = URL.parse(value.trim());
  return !!url && /(^|\.)youtube\.com$/i.test(url.hostname) && url.pathname.startsWith('/@');
}

// --- Hesap–kulüp eşlemesi (WEB-147; BE-223, BE-270) ---

type MatchSource = Pick<
  IngestSourceDTO,
  | 'kind'
  | 'adapter'
  | 'club_id'
  | 'club_verified'
  | 'club_match_refused'
  | 'enabled'
  | 'paused_reason'
>;

/** Eşleme listesinin süzgeci (`?durum=refused`): onay bekleyen kuyruk (parametresiz) ve reddedilenler (BE-273). */
export const MATCH_REFUSED = 'refused';
export const matchQuery = (refused: boolean): AdminListIngestSourcesParams =>
  refused
    ? { club_match_refused: 'true' }
    : { club_verified: 'false', club_match_refused: 'false' };

/** Kulübün sayfasında bulunan hesap eşleme onayını bekliyor: onaya kadar okunmaz, Sürdür ve ayarlar gösterilmez. */
export const isMatchReview = (source: Pick<IngestSourceDTO, 'paused_reason'>) =>
  source.paused_reason === 'match_review';

/**
 * Eşleme kararları ve gövdeleri (`adminUpdateIngestSource`):
 * - `confirm`: onayla; onay bekleyen kaynağı Go başlatır.
 * - `reject`: yanlış eşleme; hesap okunmaz (`paused_reason=admin`), resmî liste eşlemeyi yeniden onaylamaz.
 * - `withdraw`: onayı geri al; kaynak okunmaya devam eder. İkisinden sonra da kayıt Reddedilenler'dedir
 *   (`club_match_refused`).
 */
export const MATCH_PATCH = {
  confirm: { club_verified: true },
  reject: { club_verified: false, enabled: false },
  withdraw: { club_verified: false },
} as const;
export type MatchDecision = keyof typeof MATCH_PATCH;

/**
 * Kaynağın durumuna göre verilebilen kararlar. Reddedilmiş ve duran kaynakta "Yanlış eşleme" yok (kararın sonucu
 * zaten bu); sahibi çıkmış hesapta karar yok.
 */
export function matchDecisions(source: MatchSource): readonly MatchDecision[] {
  if (!source.club_id || isOptedOut(source)) return [];
  if (source.club_verified) return ['withdraw'];
  return source.club_match_refused && !source.enabled ? ['confirm'] : ['confirm', 'reject'];
}

/** Onay bu kaynağın bekleyen etkinliklerini yayımlar mı: sahiplenilmiş kulüpte, el değiştirmiş sitede ve çıkışta hayır. */
export const publishesOnConfirm = (source: Pick<IngestSourceDTO, 'paused_reason'>) =>
  !['claimed', 'content_mismatch', 'optout'].includes(source.paused_reason ?? '');

/**
 * Onay penceresinin maddeleri (`admin.ingest.matches.effects.<anahtar>`): Go'nun o durumda yapacakları (BE-270
 * `match_events.go`). Onay bekleyen kaynak hiç okunmamıştır, bekleyen etkinliği yoktur. Karar, kaynağın bulduğu sayfa
 * ve takvimlere de uygulanır (`children`, BE-273); sosyal hesabın ve Linktree'nin böyle alt kaynağı olmaz.
 */
export type MatchEffect =
  | 'starts'
  | 'claimed'
  | 'publishes'
  | 'staysPaused'
  | 'stops'
  | 'keepsWaiting'
  | 'unpublishes'
  | 'keepsReading'
  | 'final'
  | 'children';
export function matchEffects(source: MatchSource, decision: MatchDecision): readonly MatchEffect[] {
  const waiting = isMatchReview(source);
  const children: readonly MatchEffect[] =
    source.kind === 'social' || source.adapter === 'linktree' ? [] : ['children'];
  switch (decision) {
    case 'confirm':
      if (waiting) return ['starts', 'claimed'];
      return [
        ...(publishesOnConfirm(source) ? (['publishes'] as const) : []),
        ...(source.enabled ? [] : (['staysPaused'] as const)),
        ...children,
      ];
    case 'reject':
      return waiting ? ['stops', 'final'] : ['stops', 'keepsWaiting', 'final', ...children];
    case 'withdraw':
      return [
        'unpublishes',
        ...(source.enabled ? (['keepsReading'] as const) : []),
        'final',
        ...children,
      ];
  }
}

/** Çıkış kaydedilebilen platformlar, sözleşme sırasıyla (form ve liste süzgeci). */
export const OPT_OUT_PLATFORMS = Object.values(AdminListSocialOptOutsPlatform);

/** Kaynak yan panelinin adresi (`[kaynak]` rotası da buraya yönlenir); liste süzgeci (`durum`) korunur. */
export const sourcePanelHref = (
  sourceId: string,
  query: Readonly<Record<string, string>> = {},
) => ({
  pathname: ADMIN_PATHS.ingestSources,
  query: { ...query, [SELECTED_PARAM]: sourceId },
});

// --- Maliyet ve tazelik şeridi (BE-231 `adminGetIngestSummary`) ---

/**
 * Harcama tavanın %80'ine ulaştı mı (Go'nun iki tamsayısının karşılaştırması; tutar hesaplanmaz): `spend × 5 ≥ cap × 4`.
 * Tavan yoksa (0) uyarı yok.
 */
export function spendNearCap(month: Pick<IngestMonthDTO, 'spend_usd_micros' | 'cap_usd_micros'>) {
  return month.cap_usd_micros > 0 && month.spend_usd_micros * 5 >= month.cap_usd_micros * 4;
}

// --- Çekimler (07 §4.9 KL; BE-231 `adminListIngestRuns`) ---

/** Başarısız sayılan sonuçlar (Go `Outcome.Failed`; değişmemiş ve başarılı dışı her şey). */
export const OK_OUTCOMES = ['ok', 'unchanged', 'not_modified'] as const;
export type Outcome = IngestRunDTO['outcome'];
export const isFailedOutcome = (outcome: string) =>
  !(OK_OUTCOMES as readonly string[]).includes(outcome);

/** Sonuç süzgecinin "hepsi başarısız" değeri. */
export const FAILED_OUTCOMES_VALUE = 'basarisiz';

/** Sonuç süzgeci → Go `outcome` (virgüllü); bilinmeyen değer yok sayılır. */
export function outcomeQuery(value: string | undefined, outcomes: readonly string[]) {
  if (!value) return undefined;
  if (value === FAILED_OUTCOMES_VALUE) return outcomes.filter(isFailedOutcome).join(',');
  return outcomes.includes(value) ? value : undefined;
}

/** Çekim zamanlarının günü (gün başlıkları ve "bugün"). */
export const TURKEY_TIME_ZONE = 'Europe/Istanbul';

/** Tarih ön ayarları (gün sayısı); yoksa bütün çekimler (Go 90 gün tutar). */
export const RUN_DATE_PRESETS = { bugun: 0, '7-gun': 7, '30-gun': 30 } as const;
export type RunDatePreset = keyof typeof RUN_DATE_PRESETS;
export const isRunDatePreset = (value: unknown): value is RunDatePreset =>
  typeof value === 'string' && Object.hasOwn(RUN_DATE_PRESETS, value);

/**
 * Ön ayarın başlangıç anı (`from`): "bugün" Türkiye gününün başı (Türkiye 2016'dan beri sabit UTC+3), ötekiler şu
 * andan N gün önce. Tarih aritmetiği; tutar değil.
 */
export function runsFrom(preset: RunDatePreset, now: Date): string {
  const days = RUN_DATE_PRESETS[preset];
  if (days === 0) return new Date(`${dayKey(now, TURKEY_TIME_ZONE)}T00:00:00+03:00`).toISOString();
  return new Date(now.getTime() - days * 86_400_000).toISOString();
}

/**
 * Çekimin insan diliyle sorunu (07 §8.1 ek kabul: ham `error_code` yalnız katlanır ayrıntıda). Anahtar
 * `admin.ingest.problems.<key>`; bilinmeyen kod genel metne düşer. `null`: başarılı/değişmemiş çekimde sorun yok.
 */
export type RunProblem =
  | { key: 'httpNotFound' | 'httpForbidden' | 'httpServer' | 'httpOther'; status?: number }
  | {
      key:
        | 'timeout'
        | 'network'
        | 'tooLarge'
        | 'contentType'
        | 'robotsUnreachable'
        | 'robotsDenied'
        | 'blocked'
        | 'parse'
        | 'extractor'
        | 'extractorOff'
        | 'unsupported'
        | 'contentMismatch'
        | 'linktreeOff'
        | 'youtubeApiOff'
        | 'youtubeQuota'
        | 'youtubeRateLimited'
        | 'youtubeKeyRefused'
        | 'rejectedEntries'
        | 'unknown';
    };

const FETCH_CODES: Readonly<Record<string, RunProblem['key']>> = {
  timeout: 'timeout',
  network: 'network',
  too_large: 'tooLarge',
  content_type: 'contentType',
  robots_unreachable: 'robotsUnreachable',
  extractor: 'extractor',
  extractor_off: 'extractorOff',
  content_mismatch: 'contentMismatch',
  // Linktree okuması ayarla kapalı: istek gönderilmez (BE-273).
  linktree_off: 'linktreeOff',
  // YouTube Data API ile kanal okuması (BE-262): kota ve hız sınırı hata sayılmaz, sonraki koşuda yeniden denenir.
  youtube_api_off: 'youtubeApiOff',
  youtube_quota: 'youtubeQuota',
  youtube_rate_limited: 'youtubeRateLimited',
  youtube_key_refused: 'youtubeKeyRefused',
};

export function runProblem(run: {
  outcome: string;
  http_status?: number;
  error_code?: string;
}): RunProblem | null {
  const code = run.error_code ?? '';
  if (code.startsWith('rejected:')) return { key: 'rejectedEntries' };
  if (FETCH_CODES[code]) return { key: FETCH_CODES[code] } as RunProblem;
  switch (run.outcome) {
    case 'ok':
    case 'unchanged':
    case 'not_modified':
      return null;
    case 'http_error': {
      const status = run.http_status;
      if (status === 404 || status === 410) return { key: 'httpNotFound', status };
      if (status === 401 || status === 403) return { key: 'httpForbidden', status };
      if (status && status >= 500) return { key: 'httpServer', status };
      return { key: 'httpOther', status };
    }
    case 'robots_denied':
      return { key: 'robotsDenied' };
    case 'blocked':
      return { key: 'blocked' };
    case 'parse_error':
      return { key: 'parse' };
    case 'extract_error':
      return { key: 'extractor' };
    case 'unsupported':
      return { key: 'unsupported' };
    case 'fetch_error':
      return { key: 'network' };
    default:
      return { key: 'unknown' };
  }
}

/** Kaynağın son sorunu: en yeni çekim başarısızsa onun sorunu (Go `runs` en yeni önce). */
export function lastProblem(runs: readonly IngestRunDTO[]) {
  const latest = runs[0];
  if (!latest) return null;
  const problem = runProblem(latest);
  return problem ? { problem, run: latest } : null;
}
