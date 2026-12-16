import type { BasamakAdimi } from '@/components/koro/grafik/basamak';
import type { BolumluParca } from '@/components/koro/grafik/bolumlu';
import type { CubukSatiri } from '@/components/koro/grafik/cubuk-listesi';
import type { OlcerVerisi } from '@/components/koro/grafik/olcer';
import { kitleTahmini, tamSayi, ulasilanKitle } from '@/components/koro/grafik/sayi';

/**
 * Panel grafiklerinin örnek verisi (WEB-108, `/bilesenler`; koro-design `prototipler/_kaynak/panel-ornek.mjs`). Sayılar
 * sözleşme biçimindedir (Go'nun `AudienceCountDTO`'su, `KeyCount`'u, `FeatureUsageDTO`'su); gerçek kişi ya da şirket
 * değil.
 */
export const SAMPLE_KITLELER: readonly CubukSatiri[] = [
  {
    anahtar: 'k1',
    ad: 'Kariyer kulübü üyeleri · beş üniversite',
    deger: kitleTahmini({ count: 3400, below_threshold: false }),
  },
  {
    anahtar: 'k2',
    ad: 'İTÜ ve YTÜ · bilgisayar ve elektrik · 3–4. sınıf',
    deger: kitleTahmini({ count: 1250, below_threshold: false }),
  },
  {
    anahtar: 'k3',
    ad: 'ODTÜ endüstri mühendisliği · 4. sınıf',
    deger: kitleTahmini({ count: 150, below_threshold: false }),
  },
  {
    anahtar: 'k4',
    ad: 'Sabancı · girişimcilik kulübü · 1. sınıf',
    deger: kitleTahmini({ count: null, below_threshold: true }),
  },
];

export const SAMPLE_GONDERIM_DURUMLARI: readonly CubukSatiri[] = [
  { anahtar: 'scheduled', ad: 'Planlandı', deger: tamSayi(1) },
  { anahtar: 'running', ad: 'Gönderiliyor', deger: tamSayi(0) },
  { anahtar: 'completed', ad: 'Tamamlandı', deger: tamSayi(2) },
  { anahtar: 'cancelled', ad: 'İptal edildi', deger: tamSayi(0) },
  { anahtar: 'failed', ad: 'Gönderilemedi', deger: tamSayi(0) },
];

export const SAMPLE_ULASIM: readonly BasamakAdimi[] = [
  {
    anahtar: 'eligible',
    ad: 'Hedeflenen',
    deger: ulasilanKitle({ count: 2400, below_threshold: false }),
  },
  { anahtar: 'sent', ad: 'Ulaşan', deger: ulasilanKitle({ count: 1800, below_threshold: false }) },
];

export const SAMPLE_ULASIM_ESIK_ALTI: readonly BasamakAdimi[] = [
  {
    anahtar: 'eligible',
    ad: 'Hedeflenen',
    deger: ulasilanKitle({ count: 120, below_threshold: false }),
  },
  {
    anahtar: 'consented',
    ad: 'İzin veren',
    deger: ulasilanKitle({ count: 60, below_threshold: false }),
  },
  { anahtar: 'sent', ad: 'Ulaşan', deger: ulasilanKitle({ count: null, below_threshold: true }) },
];

export const SAMPLE_TESLIM: readonly BolumluParca[] = [
  { anahtar: 'pending', ad: 'Teslim bekliyor', deger: 1 },
  { anahtar: 'marked', ad: 'Onayını bekliyor', deger: 3 },
  { anahtar: 'fulfilled', ad: 'Teslim edildi', deger: 1 },
  { anahtar: 'disputed', ad: 'İtirazlı', deger: 0 },
  { anahtar: 'cancelled', ad: 'İptal edildi', deger: 0 },
];

export const SAMPLE_TALEPLER: readonly BolumluParca[] = [
  { anahtar: 'pending', ad: 'Yanıt bekliyor', deger: 3 },
  { anahtar: 'accepted', ad: 'Kabul edildi', deger: 5 },
  { anahtar: 'declined', ad: 'Reddedildi', deger: 3 },
  { anahtar: 'expired', ad: 'Süresi doldu', deger: 2 },
  { anahtar: 'withdrawn', ad: 'Geri çekildi', deger: 1 },
];

export const SAMPLE_HAKLAR: readonly OlcerVerisi[] = [
  { anahtar: 'targeted_post', ad: 'Hedefli gönderi', kullanilan: 3, toplam: 4, kalan: 1 },
  { anahtar: 'targeted_dispatch', ad: 'Hedefli bildirim', kullanilan: 3, toplam: 5, kalan: 2 },
  { anahtar: 'contact_request', ad: 'İletişim talebi', kullanilan: 14, toplam: 30, kalan: 16 },
  {
    anahtar: 'discovery_access',
    ad: 'Keşif erişimi',
    kullanilan: 1,
    toplam: 1,
    kalan: 0,
    bitis: '2027-02-28T20:59:59Z',
  },
];
