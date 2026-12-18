import { z } from 'zod';

import {
  completeUpload,
  createUpload,
  deleteMyFile,
} from '@/lib/api/generated/endpoints/files/files';
import type {
  CreateUploadInputBodyContentType,
  CreateUploadInputBodyPurpose,
} from '@/lib/api/generated/model';
import { UPLOAD_RULES } from '@/lib/api/generated/upload-rules';
import { createUploadBodySizeBytesMax } from '@/lib/api/generated/zod/files/files.zod';
import { ApiError, okData } from '@/lib/api/http';
import { FormMessageError } from '@/lib/forms/problem-fields';

import type { KeptUpload, UploadKeeper } from './upload-keeper';

/**
 * Dosya yükleme (backend 04 §1.14, `internal/files`): Go dosyayı hiç almaz.
 *
 * 1. `createUpload` (amaç, ad, tür, boyut) → Go izin listesini denetler, 10 dk geçerli imzalı `PUT` adresi döner;
 * 2. tarayıcı dosyayı **doğrudan** nesne depolamaya `PUT` eder (yalnız Go'nun verdiği `upload_headers`; cookie
 *    ve Referer gitmez; CSP `connect-src` → `KORO_STORAGE_ORIGIN`);
 * 3. `completeUpload` (SHA-256) → Go boyutu, özeti ve içerik baytlarını doğrular, virüs taramasını kuyruğa alır;
 * 4. dosya kimliği kayda bağlanır (`createMyCv`, `submitEduDocument`, org logosu `updateOrg`, etkinlik kapağı; org
 *    amaçlarında `orgId` zorunlu: `OrgUploadPurpose`, WEB-010). Go bağlamayı reddederse bağlanmamış dosya
 *    silinir (`deleteMyFile`, en iyi çaba); sonuç belirsizse (ağ, 5xx) silinmez, yeniden denemede aynı yükleme
 *    kullanılır (`UploadKeeper`, WEB-136).
 *
 * İstemci ön denetimi (tür, boyut) yalnız erken geri bildirimdir ve gereksiz istek gitmesin diyedir; asıl denetim
 * Go'dadır (içerik baytları, amaç sınırı, tarama). Amaç başına liste sözleşmenin `x-koro-upload-rules` uzantısından
 * üretilir (`UPLOAD_RULES`, `scripts/gen-contract.mjs`; BE-123): kural kopyası yok.
 */
export type UploadPurpose = CreateUploadInputBodyPurpose;
type ContentType = CreateUploadInputBodyContentType;

const MB = 1024 * 1024;

export { UPLOAD_RULES };

/**
 * Org kimliği göndermeden yüklenebilen amaçlar (`org_id: none`, ayrıca `optional`): `uploadFile` org kimliği
 * göndermez. Org kimliği isteğe bağlı amaç (hukuki taraf belgesi, banka hesabı kanıtı, fatura PDF'i) çağıranın
 * kendi dosyası olarak da yüklenir: finans yönetimi (WEB-017) org'a bağlı olmayan taraf için belge ekler.
 */
export type SelfUploadPurpose = {
  [K in UploadPurpose]: (typeof UPLOAD_RULES)[K]['org_id'] extends 'none' | 'optional' ? K : never;
}[UploadPurpose];

/**
 * Org'un dosyası (`org_id: required`; org logosu, etkinlik kapağı …): `uploadFile` `orgId` ister (WEB-010). Org kimliği
 * isteğe bağlı amaçlar (`org_id: optional`; hukuki taraf belgesi, banka hesabı kanıtı, fatura PDF'i) org panelinden
 * de org adına yüklenir: Go'nun yükleme yetkisi org rolünü dosyanın org'undan okur (03 k30; WEB-012).
 */
export type OrgUploadPurpose = {
  [K in UploadPurpose]: (typeof UPLOAD_RULES)[K]['org_id'] extends 'required' | 'optional'
    ? K
    : never;
}[UploadPurpose];

export const UPLOAD_ERROR_KEYS = {
  required: 'forms.upload.required',
  type: 'forms.upload.type',
  size: 'forms.upload.size',
  transfer: 'forms.upload.transfer',
  infected: 'forms.upload.infected',
  scanTimeout: 'forms.upload.scanTimeout',
} as const;

/** Sözleşmenin genel üst sınırı (`CreateUploadInputBody.size_bytes` maximum); amaç sınırı bunu aşamaz. */
const CONTRACT_MAX_BYTES = createUploadBodySizeBytesMax;

/** Dosya alanının (`FileField`, değer `FileList`) Zod şeması: tek dosya, amaca uygun tür ve boyut → `File`. */
export function fileSchema(purpose: UploadPurpose) {
  const rule = UPLOAD_RULES[purpose];
  const maxBytes = Math.min(rule.max_bytes, CONTRACT_MAX_BYTES);
  return z.custom<FileList>().transform((list, ctx): File => {
    const file = list && typeof list === 'object' && 'length' in list ? list[0] : undefined;
    if (!file) {
      ctx.addIssue({ code: 'custom', message: UPLOAD_ERROR_KEYS.required });
      return z.NEVER;
    }
    if (!(rule.mime_types as readonly string[]).includes(file.type)) {
      ctx.addIssue({ code: 'custom', message: UPLOAD_ERROR_KEYS.type });
      return z.NEVER;
    }
    if (file.size < 1 || file.size > maxBytes) {
      ctx.addIssue({ code: 'custom', message: UPLOAD_ERROR_KEYS.size });
      return z.NEVER;
    }
    return file;
  });
}

/** İsteğe bağlı dosya alanı (ör. etkinlik kapağı; WEB-010): dosya seçilmediyse `undefined`, seçildiyse `fileSchema`. */
export function optionalFileSchema(purpose: UploadPurpose) {
  return z.preprocess(
    (value) =>
      value && typeof value === 'object' && 'length' in value && (value as FileList).length > 0
        ? value
        : undefined,
    fileSchema(purpose).optional(),
  );
}

/** Megabayt cinsinden amaç sınırı (ipucu metni için). */
export function maxMegabytes(purpose: UploadPurpose): number {
  return Math.floor(Math.min(UPLOAD_RULES[purpose].max_bytes, CONTRACT_MAX_BYTES) / MB);
}

async function sha256Hex(bytes: BufferSource): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

type UploadOptions = { fetchImpl?: typeof fetch };

/** Yeniden denemenin aynı yüklemeyi kullanması (`keeper.begin(içerik, dosyalar)`; kayıt oluşturan formlar). */
type RetryOptions = { keeper?: UploadKeeper };

/**
 * Bağlamadan önce virüs taramasını bekle (BE-158: kanıt yenileme uçları taranmamış dosyayı 409 `files.not_clean` ile
 * reddeder). `completeUpload` aynı özetle yinelenince dosyanın güncel durumunu döndürür; `SCAN_POLL_DELAYS_MS`
 * aralıklarıyla (~1 dk) sorulur. `clean`/`skipped` → bağla; `infected` → form iletisi; süre dolarsa form iletisi
 * (dosya silinir, kullanıcı birkaç dakika sonra yeniden yükler). `sleep` yalnız testler için.
 */
type ScanOptions = { awaitScan?: boolean; sleep?: (ms: number) => Promise<void> };

export const SCAN_POLL_DELAYS_MS: readonly number[] = [
  1000, 2000, 3000, 4000, 5000, 5000, 5000, 5000, 5000, 5000, 5000, 5000, 5000,
];

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** `reused`: sonucu bilinmeyen önceki denemenin yüklemesi (`UploadKeeper`). */
type Uploaded = KeptUpload & { reused?: boolean };

async function waitForScan(
  { fileId, sha256, scan }: KeptUpload,
  sleep: (ms: number) => Promise<void> = delay,
): Promise<void> {
  let status = scan;
  for (const ms of SCAN_POLL_DELAYS_MS) {
    if (status === 'clean' || status === 'skipped') return;
    if (status === 'infected') throw new FormMessageError(UPLOAD_ERROR_KEYS.infected);
    await sleep(ms);
    status = okData(await completeUpload(fileId, { sha256 })).scan_status;
  }
  if (status === 'clean' || status === 'skipped') return;
  throw new FormMessageError(
    status === 'infected' ? UPLOAD_ERROR_KEYS.infected : UPLOAD_ERROR_KEYS.scanTimeout,
  );
}
type OrgUploadOptions = UploadOptions & { orgId: string };

/** 1–3. adımlar: dosyayı yükler ve doğrulatır; dosya kimliğini döner. Hata: `ApiError` ya da `FormMessageError`. */
export async function uploadFile(
  file: File,
  purpose: SelfUploadPurpose,
  options?: UploadOptions,
): Promise<string>;
export async function uploadFile(
  file: File,
  purpose: OrgUploadPurpose,
  options: OrgUploadOptions,
): Promise<string>;
export async function uploadFile(
  file: File,
  purpose: SelfUploadPurpose | OrgUploadPurpose,
  options?: UploadOptions & { orgId?: string },
): Promise<string> {
  return (await uploadAny(file, purpose, options)).fileId;
}

async function uploadAny(
  file: File,
  purpose: UploadPurpose,
  { fetchImpl = fetch, orgId, keeper }: UploadOptions & RetryOptions & { orgId?: string } = {},
): Promise<Uploaded> {
  // Dosya bir kez okunur (en çok 10 MB): özet ve gönderilen baytlar aynıdır.
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sha256 = await sha256Hex(bytes);
  const kept = keeper?.take({ purpose, orgId, sha256 });
  if (kept) return { ...kept, reused: true };
  const upload = okData(
    await createUpload({
      purpose,
      filename: file.name || purpose,
      content_type: file.type as ContentType,
      size_bytes: file.size,
      ...(orgId ? { org_id: orgId } : {}),
    }),
  );
  let response: Response;
  try {
    response = await fetchImpl(upload.upload_url, {
      method: 'PUT',
      headers: upload.upload_headers,
      body: bytes,
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    });
  } catch {
    throw new FormMessageError(UPLOAD_ERROR_KEYS.transfer);
  }
  if (!response.ok) throw new FormMessageError(UPLOAD_ERROR_KEYS.transfer);
  const state = okData(await completeUpload(upload.file_id, { sha256 }));
  return { fileId: upload.file_id, purpose, orgId, sha256, scan: state.scan_status };
}

/**
 * İsteğin Go'da sonuçlanıp sonuçlanmadığı bilinmiyor: yanıt gelmedi (ağ, zaman aşımı), sunucu hatası ya da ilk deneme
 * hâlâ işleniyor. Kayıt oluşmuş olabilir.
 */
function outcomeUnknown(error: unknown): boolean {
  if (error instanceof FormMessageError) return false;
  if (!(error instanceof ApiError)) return true;
  return error.status >= 500 || error.status === 408 || error.code === 'idempotency.in_progress';
}

/** Go gövdeyi ya da dosyayı reddetti (422, `files.*`) ya da dosya taramadan geçmedi: bu yükleme işe yaramaz. */
function uploadRejected(error: unknown): boolean {
  if (error instanceof FormMessageError) return true;
  if (!(error instanceof ApiError)) return false;
  return error.status === 422 || (error.code?.startsWith('files.') ?? false);
}

/**
 * 1–4. adımlar: yükler, kayda bağlar; bağlama (ya da `awaitScan` ile tarama beklemesi) reddedilirse bağlanmamış dosyayı
 * siler ve ilk hatayı fırlatır. Sonuç belirsizse (`outcomeUnknown`) dosya silinmez, kayda bağlanmış olabilir (bağlanmamış
 * dosyayı Go bir gün sonra temizler); `keeper` verildiyse aynı içerikle yeniden deneme onu kullanır. Belirsiz bir
 * denemeden kalan yükleme, sonraki deneme başka nedenle dönse de (429, oturum) saklanır: ilk istek kaydı oluşturmuş
 * olabilir.
 */
export async function uploadAndAttach<T>(
  file: File,
  purpose: SelfUploadPurpose,
  attach: (fileId: string) => Promise<T>,
  options?: UploadOptions & ScanOptions & RetryOptions,
): Promise<T>;
export async function uploadAndAttach<T>(
  file: File,
  purpose: OrgUploadPurpose,
  attach: (fileId: string) => Promise<T>,
  options: OrgUploadOptions & ScanOptions & RetryOptions,
): Promise<T>;
export async function uploadAndAttach<T>(
  file: File,
  purpose: SelfUploadPurpose | OrgUploadPurpose,
  attach: (fileId: string) => Promise<T>,
  options?: UploadOptions & ScanOptions & RetryOptions & { orgId?: string },
): Promise<T> {
  const uploaded = await uploadAny(file, purpose, options);
  const { fileId } = uploaded;
  try {
    if (options?.awaitScan) {
      await waitForScan(uploaded, options.sleep);
      uploaded.scan = 'clean'; // yeniden denemede tarama yeniden sorulmaz
    }
    return await attach(fileId);
  } catch (error) {
    if (outcomeUnknown(error) || (uploaded.reused && !uploadRejected(error))) {
      options?.keeper?.keep(uploaded);
    } else {
      await deleteMyFile(fileId).catch(() => undefined);
    }
    throw error;
  }
}
