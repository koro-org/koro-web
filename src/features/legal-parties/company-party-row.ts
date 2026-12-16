import type { LegalPartyDTO } from '@/lib/api/generated/model';

/**
 * Alıcı yasal tarafının tablo satırı (WEB-114; izin listesi: gösterilen alanlar; VKN Go'nun maskesiyle). Saf modül:
 * sunucu sayfası eşler, istemci tablosu (`CompanyPartyTable`) yalnız satırı alır (`'use client'` dosyasından değer
 * içe aktarılmaz).
 */
export type PartyRow = Pick<
  LegalPartyDTO,
  'party_id' | 'title' | 'legal_type' | 'tax_no' | 'tax_office' | 'status'
> & { city?: string; district?: string };

export function toPartyRow(p: LegalPartyDTO): PartyRow {
  return {
    party_id: p.party_id,
    title: p.title,
    legal_type: p.legal_type,
    status: p.status,
    ...(p.tax_no ? { tax_no: p.tax_no } : {}),
    ...(p.tax_office ? { tax_office: p.tax_office } : {}),
    ...(p.address?.city ? { city: p.address.city } : {}),
    ...(p.address?.district ? { district: p.address.district } : {}),
  };
}
