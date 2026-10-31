import { webcrypto } from 'node:crypto';

import { vi } from 'vitest';

import {
  getCompleteUploadMockHandler,
  getCreateUploadMockHandler,
} from '@/lib/api/generated/endpoints/files/files.msw';
import type { FileStateScanStatus } from '@/lib/api/generated/model';

import { recorder } from './msw';

/**
 * Dosya yükleme testlerinin ortak parçaları (`features/files/upload.ts`). jsdom'un `crypto`'sunda `subtle` yoksa
 * Node'unki konur (SHA-256 için). İmzalı adrese `PUT` MSW'den değil `fetchImpl` taklidinden geçer: test, isteğin
 * yalnız Go'nun verdiği başlıklarla ve cookie'siz gittiğini doğrudan görür.
 */
export function ensureWebCrypto() {
  if (!globalThis.crypto?.subtle) vi.stubGlobal('crypto', webcrypto);
}

export const UPLOAD_URL = 'https://s3.koro.example/quarantine/obj?X-Amz-Signature=abc';
export const FILE_ID = '0190a000-0000-7000-8000-0000000000f1';

/**
 * `createUpload` + `completeUpload` işleyicileri; gövdeleri sırayla kaydeder. `scan`: `completeUpload`'un art arda
 * döndürdüğü tarama durumları (sonuncusu yinelenir; tarama beklemesi `awaitScan`, BE-158).
 */
export function uploadHandlers(scan: readonly FileStateScanStatus[] = ['pending']) {
  const create = recorder();
  const complete = recorder();
  return {
    create,
    complete,
    handlers: [
      getCreateUploadMockHandler(async (info) => {
        await create.record(info);
        return {
          file_id: FILE_ID,
          upload_url: UPLOAD_URL,
          upload_headers: { 'Content-Type': 'application/pdf' },
          expires_at: '2026-10-25T10:10:00Z',
        };
      }),
      getCompleteUploadMockHandler(async (info) => {
        await complete.record(info);
        const scan_status = scan[Math.min(complete.bodies.length - 1, scan.length - 1)]!;
        return { file_id: FILE_ID, status: 'active', scan_status };
      }),
    ],
  };
}

/** Depolamaya `PUT` taklidi (`uploadFile` `fetchImpl`). */
export function storagePut(status = 200) {
  return vi.fn(
    async (_url: string | URL | Request, _init?: RequestInit) => new Response(null, { status }),
  );
}

export function pdf(name = 'cv.pdf', content = '%PDF-1.7 test') {
  return new File([content], name, { type: 'application/pdf' });
}

/** `<input type="file">`'ın `FileList` değerinin yerine (Zod şeması testleri). */
export function fileList(...files: { name: string; type: string; size: number }[]): FileList {
  return Object.assign(files.slice(), {
    item: (i: number) => files[i] ?? null,
  }) as unknown as FileList;
}
