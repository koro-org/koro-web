import { z } from 'zod';

import { fileSchema, UPLOAD_ERROR_KEYS, uploadAndAttach } from '@/features/files/upload';
import { quickImportClubEvent } from '@/lib/api/generated/endpoints/ingest/ingest';
import type {
  QuickImportDraftDTO,
  QuickImportInputBody,
  QuickImportResultDTO,
} from '@/lib/api/generated/model';
import { QuickImportClubEventBody } from '@/lib/api/generated/zod/ingest/ingest.zod';
import { ApiError, okData } from '@/lib/api/http';
import { FormMessageError, withRateLimitMessage } from '@/lib/forms/problem-fields';

import { toZonedInput } from './datetime';
import { DEFAULT_EVENT_TIMEZONE, type EventFormInput } from './event-form-model';

// Go ingest.maxDraftImageBytes: afiş okuma sınırı genel event_cover sınırından düşük.
export const POSTER_MB = 5;

// Yalnız seçili kaynak doğrulanır ve gönderilir. Metne geçince seçilmiş dosya yüklenmez.
export const quickImportSchema = z.discriminatedUnion('source', [
  z.object({
    source: z.literal('poster'),
    poster: fileSchema('event_cover').refine(
      (file) => file.size <= POSTER_MB * 1024 * 1024,
      UPLOAD_ERROR_KEYS.size,
    ),
  }),
  z.object({
    source: z.literal('text'),
    text: QuickImportClubEventBody.shape.text.unwrap().trim().min(1),
  }),
]);

export async function readDrafts(
  orgId: string,
  input: z.output<typeof quickImportSchema>,
  signal: AbortSignal,
) {
  async function read(body: QuickImportInputBody, retry = true): Promise<QuickImportResultDTO> {
    // Çekmece tarama sırasında kapandıysa afişi okuma hizmetine iletme.
    signal.throwIfAborted();
    try {
      const response = await withRateLimitMessage(
        'eventsManage.quickImport.limit',
        quickImportClubEvent(orgId, body, { cache: 'no-store', signal }),
      );
      return okData(response);
    } catch (error) {
      // Tamamlama yanıtından hemen sonra tarama henüz görünmüyorsa aynı kimlikle bir kez daha sor.
      if (retry && body.file_ids && error instanceof ApiError && error.code === 'files.not_clean') {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        return read(body, false);
      }
      if (error instanceof ApiError && error.status === 503) {
        throw new FormMessageError('eventsManage.quickImport.unavailable');
      }
      throw error;
    }
  }

  signal.throwIfAborted();
  if (input.source === 'text') return read({ text: input.text });
  return uploadAndAttach(input.poster, 'event_cover', (fileId) => read({ file_ids: [fileId] }), {
    orgId,
    awaitScan: true,
  });
}

/** Öneri yalnız düzenlenmemiş alanlara yazılır. Saatsiz öneride gün sınırları (00:00/23:59) etkinlik saati değildir. */
export function draftFields(draft: QuickImportDraftDTO) {
  return {
    title: draft.title,
    summary: draft.summary,
    category: draft.category,
    format: draft.format,
    location_name: draft.location_name,
    starts_at: draft.all_day ? undefined : toZonedInput(draft.starts_at, DEFAULT_EVENT_TIMEZONE),
    ends_at: draft.all_day ? undefined : toZonedInput(draft.ends_at, DEFAULT_EVENT_TIMEZONE),
  } satisfies Partial<EventFormInput>;
}
