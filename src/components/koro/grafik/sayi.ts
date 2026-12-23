import type { AudienceCountDTO, HomeMetricDTO } from '@/lib/api/generated/model';

/**
 * Panelde gösterilen bir sayının biçimi (koro-design teslim/AGENTS.md "Gizlilik"; brief 04 §3.0). Sayı da eşik de Go'dan
 * gelir: Go kitle tahminini yuvarlar ve 10'un altını `null` + `below_threshold` yapar; istemci sayıyı hesaplamaz,
 * yuvarlamaz, alt sınır uydurmaz. Bu tür yalnız hangi metinle yazılacağını taşır:
 *
 * - `tam`: kesin sayı ("1.800"; durum sayaçları, hak kullanımı),
 * - `yaklasik`: kitle tahmini ("yaklaşık 3.400"; segment ve canlı sayım, sapmalı yayımlanmış tahmin),
 * - `enAz`: ulaşılan kitle ("en az 1.800"; dağıtım sayaçları),
 * - `oran`: 0–1 arası oran (Go üç ondalıkla verir; yalnız yüzde olarak yazılır),
 * - `esikAlti`: "10’dan az" (sayı yok); `esik: 20` → "20’den az" (üniversitenin dönem katılımcısı, BE-326),
 * - `veriYok`: sayı yok ve eşik de bilinmiyor (oransız oran, henüz koşmamış dağıtım),
 * - `gosterilmiyor`: oran var ama az kişiye dayandığı için yazılmaz ("10’dan az" yüzde sanılırdı; WEB-197).
 */
export type Sayi =
  | { tur: 'tam'; deger: number }
  | { tur: 'yaklasik'; deger: number }
  | { tur: 'enAz'; deger: number }
  | { tur: 'oran'; deger: number }
  | { tur: 'esikAlti'; esik?: 20 }
  | { tur: 'veriYok' }
  | { tur: 'gosterilmiyor' };

export const tamSayi = (deger: number): Sayi => ({ tur: 'tam', deger });

/** Kitle tahmini (`SegmentEstimateDTO.estimate`, canlı sayım): "yaklaşık N" ya da "10’dan az". */
export function kitleTahmini(dto: AudienceCountDTO | undefined): Sayi {
  if (!dto) return { tur: 'veriYok' };
  if (dto.below_threshold || dto.count === null) return { tur: 'esikAlti' };
  return { tur: 'yaklasik', deger: dto.count };
}

/** Ulaşılan kitle (`CompanyDispatchesDTO.eligible` / `sent`): "en az N" ya da "10’dan az". */
export function ulasilanKitle(dto: AudienceCountDTO | undefined): Sayi {
  if (!dto) return { tur: 'veriYok' };
  if (dto.below_threshold || dto.count === null) return { tur: 'esikAlti' };
  return { tur: 'enAz', deger: dto.count };
}

/**
 * Dağıtım sayacı (`DispatchDTO.eligible_count`, `consented_count`, `sent_count`): "en az N". Go `null`'ı hem "10'dan az"
 * hem "henüz koşmadı" için verir; hangisi olduğunu dağıtımın durumu söyler (`kostu`: dağıtım koştu mu). Koşmamışsa
 * "10’dan az" yazılmaz, sayı yoktur.
 */
export function dagitimSayaci(deger: number | null | undefined, kostu: boolean): Sayi {
  if (deger === null || deger === undefined)
    return kostu ? { tur: 'esikAlti' } : { tur: 'veriYok' };
  return { tur: 'enAz', deger };
}

/**
 * Ana sayfa ölçüsü (`HomeMetricDTO`): `format` biçimi seçer. Go `estimate`'i yalnız üniversitenin dönem katılımcısında
 * verir ve o alt sınırdır (BE-326): "en az N", `value: null` → "20’den az". Oranda `null` → "veri yok".
 */
export function metrikSayisi(metric: Pick<HomeMetricDTO, 'format' | 'value'>): Sayi {
  const { format, value } = metric;
  if (value === null || value === undefined)
    return format === 'estimate' ? { tur: 'esikAlti', esik: 20 } : { tur: 'veriYok' };
  if (format === 'rate') return { tur: 'oran', deger: value };
  if (format === 'estimate') return { tur: 'enAz', deger: value };
  return { tur: 'tam', deger: value };
}

/** Çubuk boyu için sayısal değer: oran ve sayısız biçimlerde yok (çubuk boyu yalnız sayıdan çizilir). */
export function cubukDegeri(sayi: Sayi): number | undefined {
  return sayi.tur === 'tam' || sayi.tur === 'yaklasik' || sayi.tur === 'enAz'
    ? sayi.deger
    : undefined;
}

/** Değer tam sayı değil mi (yuvarlanmış tahmin ya da eşik altı): çubuk boyu temsilidir. */
export const temsiliMi = (sayi: Sayi) => sayi.tur !== 'tam';
