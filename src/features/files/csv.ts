import { z } from 'zod';

import { UPLOAD_ERROR_KEYS } from './upload';

/**
 * CSV dosyası alanı (`FileField` → `FileList` → `File`). Dosya yüklenmez: metni tarayıcıda okunur ve istek gövdesinde
 * gider (havale içe aktarma WEB-017, sosyal hesaplar WEB-147). İki ucun da üst sınırı 1 MiB; içeriği Go denetler.
 */
const CSV_TYPES = ['text/csv', 'text/plain', 'application/vnd.ms-excel', ''];
const MAX_CSV_BYTES = 1024 * 1024;

export const CSV_ACCEPT = ['.csv', 'text/csv'] as const;

export const csvFile = z.custom<FileList>().transform((list, ctx): File => {
  const file = list && typeof list === 'object' && 'length' in list ? list[0] : undefined;
  if (!file) {
    ctx.addIssue({ code: 'custom', message: UPLOAD_ERROR_KEYS.required });
    return z.NEVER;
  }
  if (!CSV_TYPES.includes(file.type)) {
    ctx.addIssue({ code: 'custom', message: UPLOAD_ERROR_KEYS.type });
    return z.NEVER;
  }
  if (file.size < 1 || file.size > MAX_CSV_BYTES) {
    ctx.addIssue({ code: 'custom', message: UPLOAD_ERROR_KEYS.size });
    return z.NEVER;
  }
  return file;
});
