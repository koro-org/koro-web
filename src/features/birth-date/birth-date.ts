import { UpdateMeBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { blankAsUndefined } from '@/lib/forms/schema';

/**
 * Doğum tarihi (Q-52, BE-202; saf, birim testli). Öğrencinin yaşı bilinmeli: doğum tarihi olmayan öğrenciyi Go
 * 18 yaşından küçük sayar (`getMe.is_minor`) ve girişten sonra tarihi ister (`getMe.birth_date_required`). Karar ve
 * korumalar Go'da: istemci yaş hesaplamaz, kapı açmaz; yalnız Go'nun iki alanını okuyup istemi ve formu gösterir.
 * Tarih bir kez yazılır (`updateMe`; farklı tarih 409 `identity.birth_date_locked`), düzeltme başvuruyla.
 *
 * Biçim kuralı sözleşmeden (`YYYY-MM-DD`, `<input type="date">` değeri); geçerli aralığı (1900 … bugün) Go denetler
 * (422 `identity.invalid_birth_date` → alan).
 */
const BIRTH_DATE = UpdateMeBody.shape.birth_date.unwrap();

/** Boş bırakılamayan doğum tarihi (istem; hesapta tarih yokken öğrenci doğrulama formları). */
export const requiredBirthDate = BIRTH_DATE;

/** İsteğe bağlı doğum tarihi: boş alan gönderilmez (hesap bilgileri; tarih zaten varken gösterilmeyen alan). */
export const optionalBirthDate = blankAsUndefined(BIRTH_DATE.optional());

/**
 * Öğrenci doğrulama formlarının alanı (`startEduVerification`, `submitEduDocument`): hesapta doğum tarihi yoksa
 * zorunlu; varsa alan çizilmez, değer gönderilmez (Go gövdedekini yok sayar).
 */
export function eduBirthDate(needed: boolean) {
  return needed ? requiredBirthDate : optionalBirthDate;
}

/** Gövdeye yalnız dolu doğum tarihi girer. */
export function withBirthDate<T extends object>(
  body: T,
  birthDate: string | undefined,
): T & { birth_date?: string } {
  return birthDate ? { ...body, birth_date: birthDate } : body;
}
