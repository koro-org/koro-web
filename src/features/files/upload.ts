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
 * 4. dosya kimliği kayda bağlanır (`createMyCv`, `submitEduDocument`). Bağlama başarısızsa bağlanmamış dosya
 *    silinir (`deleteMyFile`, en iyi çaba).
 *
 * İstemci ön denetimi (tür, boyut) yalnız erken geri bildirimdir ve gereksiz istek gitmesin diyedir; asıl denetim
 * Go'dadır (içerik baytları, amaç sınırı, tarama). Amaç başına liste sözleşmede yok (yalnız genel tür listesi ve
 * 10 MB üst sınır): `UPLOAD_RULES` backend `internal/files/purpose.go` tablosunun bu sayfalarda kullanılan
 * satırlarıdır (WEB-004 karar kaydı; sözleşmeye girmesi BE önerisi).
 */
export type UploadPurpose = CreateUploadInputBodyPurpose;
type ContentType = CreateUploadInputBodyContentType;

const MB = 1024 * 1024;

export const UPLOAD_RULES = {
  cv: { types: ['application/pdf'], maxBytes: 10 * MB },
  edu_document: { types: ['application/pdf', 'image/jpeg', 'image/png'], maxBytes: 10 * MB },
} as const satisfies Partial<
  Record<UploadPurpose, { types: readonly ContentType[]; maxBytes: number }>
>;

export type RuledPurpose = keyof typeof UPLOAD_RULES;

export const UPLOAD_ERROR_KEYS = {
  required: 'forms.upload.required',
  type: 'forms.upload.type',
  size: 'forms.upload.size',
  transfer: 'forms.upload.transfer',
} as const;

/** Sözleşmenin genel üst sınırı (`CreateUploadInputBody.size_bytes` maximum); amaç sınırı bunu aşamaz. */
const CONTRACT_MAX_BYTES = createUploadBodySizeBytesMax;

/** Dosya alanının (`FileField`, değer `FileList`) Zod şeması: tek dosya, amaca uygun tür ve boyut → `File`. */
export function fileSchema(purpose: RuledPurpose) {
  const rule = UPLOAD_RULES[purpose];
  const maxBytes = Math.min(rule.maxBytes, CONTRACT_MAX_BYTES);
  return z.custom<FileList>().transform((list, ctx): File => {
    const file = list && typeof list === 'object' && 'length' in list ? list[0] : undefined;
    if (!file) {
      ctx.addIssue({ code: 'custom', message: UPLOAD_ERROR_KEYS.required });
      return z.NEVER;
    }
    if (!(rule.types as readonly string[]).includes(file.type)) {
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

/** Megabayt cinsinden amaç sınırı (ipucu metni için). */
export function maxMegabytes(purpose: RuledPurpose): number {
  return Math.floor(UPLOAD_RULES[purpose].maxBytes / MB);
}

async function sha256Hex(bytes: BufferSource): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

type UploadOptions = { fetchImpl?: typeof fetch };

/** 1–3. adımlar: dosyayı yükler ve doğrulatır; dosya kimliğini döner. Hata: `ApiError` ya da `FormMessageError`. */
export async function uploadFile(
  file: File,
  purpose: RuledPurpose,
  { fetchImpl = fetch }: UploadOptions = {},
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
  purpose: RuledPurpose,
  attach: (fileId: string) => Promise<T>,
  options?: UploadOptions,
): Promise<T> {
  const fileId = await uploadFile(file, purpose, options);
  try {
    return await attach(fileId);
  } catch (error) {
    await deleteMyFile(fileId).catch(() => undefined);
    throw error;
  }
}
