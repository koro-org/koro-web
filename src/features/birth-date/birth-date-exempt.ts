import { DATA_REQUESTS_PATH, PRIVACY_SETTINGS_PATH } from '@/lib/routes';

/**
 * İstemin örtmediği ekranlar: kişisel veri başvuruları (silme, düzeltme dahil; KVKK md. 11) ve rızalar (geri çekme;
 * WEB-111'den beri Gizlilik sayfasının "İzinler" bölümü, bu yüzden muaf kök Gizlilik sayfasıdır).
 * Go bu hesapta hiçbir ucu kapatmaz (BE-202: sert kapı yok); web de kişinin haklarını doğum tarihine bağlamaz. Başka
 * her oturumlu ekranda istem kapatılamaz. Gösterim kararıdır, koruma Go'da. Şemasız modül: kapı oturumlu her sayfanın
 * kabuğundadır, `birth-date.ts` zod getirir (WEB-214).
 */
const EXEMPT_ROOTS = [DATA_REQUESTS_PATH, PRIVACY_SETTINGS_PATH] as const;

/** Yol (dil öneki olmadan, `usePathname`) doğum tarihi isteminden muaf mı? */
export function isBirthDateExemptPath(pathname: string): boolean {
  return EXEMPT_ROOTS.some((root) => pathname === root || pathname.startsWith(`${root}/`));
}
