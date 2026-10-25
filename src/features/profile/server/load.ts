import 'server-only';

import { fetchMine } from '@/features/me/server/fetch';
import {
  type getMyEduVerificationResponse,
  getGetMyEduVerificationUrl,
} from '@/lib/api/generated/endpoints/identity/identity';
import {
  type getMyStudentProfileResponse,
  getGetMyStudentProfileUrl,
  type listMyCvsResponse,
  getListMyCvsUrl,
} from '@/lib/api/generated/endpoints/students/students';

/**
 * Profil sayfalarının verisi (istek başına, `serverFetch`; önbellek yok). Öğrenci doğrulaması olmayan (ya da
 * süresi geçmiş) hesapta öğrenci uçları 403 `students.verification_required` döner: bölüm `null` olur ve sayfa
 * doğrulama bağlantısını gösterir (karar Go'nun).
 */
export const STUDENT_ABSENT = ['students.verification_required'] as const;

export function loadStudentProfile() {
  return fetchMine<getMyStudentProfileResponse>(getGetMyStudentProfileUrl(), {
    missing: STUDENT_ABSENT,
  });
}

export async function loadCvs() {
  const list = await fetchMine<listMyCvsResponse>(getListMyCvsUrl(), { missing: STUDENT_ABSENT });
  return list?.items ?? null;
}

export function loadEduVerification() {
  return fetchMine<getMyEduVerificationResponse>(getGetMyEduVerificationUrl());
}
