import { ApiError } from '@/lib/api/http';
import { FormMessageError } from '@/lib/forms/problem-fields';

/** Şikâyetin tarafı olan moderatörün metni (BE-183, BE-194). Sayfa, karar formu ve mesaj kopyası ortak kullanır. */
export const INTERESTED_MESSAGE_KEY = 'admin.moderation.report.interested';

/**
 * Bu ekranlara giren moderatöre Go'nun düz 403 `forbidden`'ı tek şey söyler: şikâyette taraf. Her hedefte (BE-194):
 * raporu açan; şikâyet edilen org'un ya da gönderinin kuruluşunun şu anki üyesi; gönderinin yazarı; konuşmanın tarafı.
 * Platform yöneticisi de bağlı; üyelik değişince önceden açılan şikâyet de 403 olabilir. MFA ve dört göz kendi koduyla
 * gelir, dokunulmaz.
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
