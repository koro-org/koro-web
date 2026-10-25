import type { MeDTO } from '@/lib/api/generated/model';

/**
 * Öğrenci bölümleri (profil alanları, CV, doğrulama, gizlilik bağlantıları) gösterilsin mi: öğrenci olarak kayıtlı
 * ya da öğrenci doğrulaması olmuş hesap. Yalnız gösterim kararıdır; öğrenci uçlarına erişime her istekte Go karar
 * verir (`students.verification_required`).
 */
export function showsStudentSections(me: Pick<MeDTO, 'signup_persona' | 'student'>): boolean {
  return me.signup_persona === 'student' || me.student.status !== 'none';
}
