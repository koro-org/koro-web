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
import { okData } from '@/lib/api/http';
import { FormMessageError } from '@/lib/forms/problem-fields';

/**
 * Dosya yükleme (backend 04 §1.14, `internal/files`): Go dosyayı hiç almaz.
 *
 * 1. `createUpload` (amaç, ad, tür, boyut) → Go izin listesini denetler, 10 dk geçerli imzalı `PUT` adresi döner;
 * 2. tarayıcı dosyayı **doğrudan** nesne depolamaya `PUT` eder (yalnız Go'nun verdiği `upload_headers`; cookie
 *    ve Referer gitmez; CSP `connect-src` → `KORO_STORAGE_ORIGIN`);
 * 3. `completeUpload` (SHA-256) → Go boyutu, özeti ve içerik baytlarını doğrular, virüs taramasını kuyruğa alır;
 * 4. dosya kimliği kayda bağlanır (`createMyCv`, `submitEduDocument`, org logosu `updateOrg`, etkinlik kapağı; org
 *    amaçlarında `orgId` zorunlu: `OrgUploadPurpose`, WEB-010). Bağlama başarısızsa bağlanmamış dosya
 *    silinir (`deleteMyFile`, en iyi çaba).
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
  return uploadAny(file, purpose, options);
}

async function uploadAny(
  file: File,
  purpose: UploadPurpose,
  { fetchImpl = fetch, orgId }: UploadOptions & { orgId?: string } = {},
): Promise<string> {
  // Dosya bir kez okunur (en çok 10 MB): özet ve gönderilen baytlar aynıdır.
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sha256 = await sha256Hex(bytes);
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
  okData(await completeUpload(upload.file_id, { sha256 }));
  return upload.file_id;
}

/** 1–4. adımlar: yükler, kayda bağlar; bağlama başarısızsa bağlanmamış dosyayı siler ve ilk hatayı fırlatır. */
export async function uploadAndAttach<T>(
  file: File,
  purpose: SelfUploadPurpose,
  attach: (fileId: string) => Promise<T>,
  options?: UploadOptions,
): Promise<T>;
export async function uploadAndAttach<T>(
  file: File,
  purpose: OrgUploadPurpose,
  attach: (fileId: string) => Promise<T>,
  options: OrgUploadOptions,
): Promise<T>;
export async function uploadAndAttach<T>(
  file: File,
  purpose: SelfUploadPurpose | OrgUploadPurpose,
  attach: (fileId: string) => Promise<T>,
  options?: UploadOptions & { orgId?: string },
): Promise<T> {
  const fileId = await uploadAny(file, purpose, options);
  try {
    return await attach(fileId);
  } catch (error) {
    await deleteMyFile(fileId).catch(() => undefined);
    throw error;
  }
}
