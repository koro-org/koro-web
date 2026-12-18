import { useState } from 'react';

import type { CreateUploadInputBodyPurpose, FileStateScanStatus } from '@/lib/api/generated/model';

/** Yüklenmiş, kayda bağlandığı bilinmeyen dosya. */
export type KeptUpload = {
  fileId: string;
  purpose: CreateUploadInputBodyPurpose;
  orgId: string | undefined;
  sha256: string;
  scan: FileStateScanStatus;
};

/**
 * Yanıtı gelmeyen gönderimin yüklemeleri (WEB-136). `Idempotency-Key` gövdeye, gövde dosya kimliğine bağlıdır: dosya
 * yeniden yüklenirse aynı içerik yeni anahtarla gider ve Go kaydı ikinci kez oluşturur. Tutucu, `useIdempotencyKeeper`
 * ile aynı bileşende durur ve aynı içerik + aynı dosyalarla yeniden denemede ilk yüklemenin kimliklerini geri verir:
 * gövde ve anahtar aynı kalır, Go ilk yanıtı oynatır. İçerik ya da dosyalardan biri değişince tutulanlar unutulur
 * (yeni yükleme, yeni anahtar). Yalnız bellekte; dosyanın kendisi tutulmaz.
 */
export type UploadKeeper = {
  /** Gönderimin başı: `content` dosya kimliği içermeyen gövdedir; öncekinden farklıysa tutulanlar unutulur. */
  begin(content: unknown, files: readonly File[]): UploadKeeper;
  /** Aynı baytların tutulan yüklemesi (varsa listeden çıkar). */
  take(upload: Pick<KeptUpload, 'purpose' | 'orgId' | 'sha256'>): KeptUpload | undefined;
  /** Sonraki denemeye sakla. */
  keep(upload: KeptUpload): void;
};

export function uploadKeeper(): UploadKeeper {
  let content: string | undefined;
  let kept: KeptUpload[] = [];
  const keeper: UploadKeeper = {
    begin(next, files) {
      const json = JSON.stringify([
        next ?? null,
        files.map((f) => [f.name, f.type, f.size, f.lastModified]),
      ]);
      if (json !== content) {
        content = json;
        kept = [];
      }
      return keeper;
    },
    take({ purpose, orgId, sha256 }) {
      const i = kept.findIndex(
        (u) => u.purpose === purpose && u.orgId === orgId && u.sha256 === sha256,
      );
      return i < 0 ? undefined : kept.splice(i, 1)[0];
    },
    keep(upload) {
      // İç içe yüklemede (gönderi görselleri) sondaki önce saklanır; başa eklemek ilk denemenin sırasını korur
      // (aynı görsel iki yuvadaysa kimlikler yer değiştirmez).
      kept.unshift(upload);
    },
  };
  return keeper;
}

/** Bileşen ömrü boyunca tek `UploadKeeper`. */
export function useUploadKeeper(): UploadKeeper {
  const [keeper] = useState(uploadKeeper);
  return keeper;
}
