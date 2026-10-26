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
