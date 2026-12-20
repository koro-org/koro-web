import type { RegistrationOrgDTO } from '@/lib/api/generated/model';

/**
 * Kayıt listesi satırının görünümü (WEB-010; saf). **Veri azaltma:** listeye yalnız ad, üniversite, durum ve tarih
 * girer; yanıtlar (`answers`) ve rıza anlık görüntüsü istemci bileşenine hiç verilmez (ayrıntı sayfası sunucuda,
 * önbelleksiz çizer). İlk sayfa sunucuda eşlenir; devam sayfaları istemcide aynı eşlemeyle.
 */
export type RegistrationRow = {
  registrationId: string;
  name: string;
  university?: string;
  status: RegistrationOrgDTO['status'];
  createdAt: string;
};

export function toRegistrationRow(r: RegistrationOrgDTO): RegistrationRow {
  return {
    registrationId: r.registration_id,
    name: `${r.user.first_name} ${r.user.last_name}`,
    ...(r.user.university ? { university: r.user.university.name } : {}),
    status: r.status,
    createdAt: r.created_at,
  };
}

/**
 * Kayıt durum süzgecinin öne çıkan seçenekleri (WEB-177, `kulup-katilim`): iş bekleyen iki durum sayılarıyla sekmede,
 * öteki durumlar ayrı "Diğer durumlar" seçiminde. Sıra Go'nun durum listesindeki sıradır.
 */
export const KEY_REGISTRATION_STATUSES = [
  'pending',
  'waitlisted',
] as const satisfies readonly RegistrationOrgDTO['status'][];

export type KeyRegistrationStatus = (typeof KEY_REGISTRATION_STATUSES)[number];

/**
 * Süzgeç seçeneğinin sayısı: `listEventRegistrations` tek sayfada (`COUNT_LIMIT`) sayılır; sözleşmede toplam yok.
 * `more` = sınırdan fazlası var ("100+"). `null` = okunamadı (sayısız etiket).
 */
export type RegistrationCount = { count: number; more: boolean } | null;

export const COUNT_LIMIT = 100;

export function isKeyRegistrationStatus(
  status: string | undefined,
): status is KeyRegistrationStatus {
  return KEY_REGISTRATION_STATUSES.some((s) => s === status);
}
