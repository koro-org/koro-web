import { ApiError } from '@/lib/api/http';
import { FormMessageError } from '@/lib/forms/problem-fields';

/** Şikâyetin tarafı olan moderatörün metni (BE-183). Sayfa, karar formu ve mesaj kopyası ortak kullanır. */
export const INTERESTED_MESSAGE_KEY = 'admin.moderation.report.interested';

/**
 * Bu ekranlara giren moderatöre Go'nun düz 403 `forbidden`'ı tek şey söyler: şikâyette taraf (raporu açan, rapordaki
 * org'un üyesi, konuşmanın öğrencisi). MFA ve dört göz kendi koduyla gelir, dokunulmaz.
 */
export async function explainInterested<R>(run: () => Promise<R>): Promise<R> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ApiError && error.code === 'forbidden') {
      throw new FormMessageError(INTERESTED_MESSAGE_KEY);
    }
    throw error;
  }
}
