import { readFileSync } from 'node:fs';
import path from 'node:path';

import {
  ANON_PROFILE_ID,
  CLUB_SLUG,
  COMPANY_ID,
  EVENT_ID,
  EVENT_SLUG,
  IMPORTED_EVENT_ID,
  RECORD_ID,
  REGISTRATION_ID,
  UNCLAIMED_CLUB_SLUG,
  UNIVERSITY_ID,
} from '../e2e/fixtures';
import { fillPattern, routeParam } from '../e2e/routes';

/**
 * Tasarım karşılaştırma görüntüleri (WEB-118): koro-design `teslim/{site,panel}/ekranlar.json`'daki her ekranın
 * koro-web'deki karşılığı. Ekran listesi, öncelik, varsayılan kullanıcı ve hedef görüntüler JSON'dan; yalnız rota
 * burada elle eşlenir (ürün rotası prototip adından farklı: NOTLAR §2 + WEB-109…114 rota kararları). Yalnız varsayılan
 * hâl çekilir (yan pencere açılmaz, `durum`/`adim` sorgusu yok); kayıt kimlikleri e2e fikstürlerinden.
 */
export type Yuzey = 'site' | 'panel';
export type Kullanici = 'anonim' | 'ogrenci' | 'yonetici';
export type Tema = 'beyaz' | 'gece';

/** Rota ya da "rota yok" gerekçesi (manifest'e yazılır, ekran atlanır). */
type Eslem = { rota: string; not?: string } | { rotaYok: string };

/** Şirket panelinin kökü (oturumdaki kişi `company_owner`: prototipin "Yönetici" rolü). */
const SIRKET = `/sirket/${COMPANY_ID}`;

const SITE: Readonly<Record<string, Eslem>> = {
  'ana-sayfa': { rota: '/' },
  etkinlikler: { rota: '/etkinlikler' },
  etkinlik: { rota: `/etkinlikler/${EVENT_ID}-${EVENT_SLUG}` },
  'kayit-tamam': {
    rotaYok: 'Kayıt penceresinin gönderim sonrası hâli (etkinlik ayrıntısı içinde); ayrı rota yok',
  },
  toplanan: { rota: `/etkinlikler/toplanan/${IMPORTED_EVENT_ID}` },
  kulup: { rota: `/kulupler/${CLUB_SLUG}` },
  universite: { rota: `/universiteler/${UNIVERSITY_ID}` },
  giris: { rota: '/giris' },
  kayit: { rota: '/kayit' },
  biletler: { rota: '/biletler' },
  bilet: { rota: `/biletler/${REGISTRATION_ID}` },
  kulupler: { rota: '/kulupler' },
  universiteler: { rota: '/universiteler' },
  // Varsayılan hâl "hazır": belirteç adresin parçasında (`#token=`), sayfa onay düğmesini gösterir.
  dogrula: { rota: `/dogrula#token=e2e${'A'.repeat(40)}` },
  'ogrenci-dogrulama': { rota: '/profil/ogrenci-dogrulama' },
  bildirimler: { rota: '/bildirimler' },
  mesajlar: { rota: '/mesajlar' },
  // Varsayılan hâl "talep": bekleyen iletişim talebi (fikstürde sabit talep kabul edilmiş, öteki kimlik bekleyen).
  konusma: { rota: `/mesajlar/talepler/${RECORD_ID}` },
  profil: { rota: '/profil' },
  kuluplerim: { rota: '/kuluplerim' },
  gizlilik: { rota: '/ayarlar/gizlilik' },
  hata: { rota: '/bulunmayan-sayfa', not: '404 hâli (durum=bulunamadi)' },
  duyurular: { rota: '/duyurular' },
  gonderi: { rota: `/gonderiler/${RECORD_ID}`, not: 'gönderi sözleşmeden üretilmiş taklit yanıt' },
  'sifre-sifirla': { rota: '/sifre-sifirla' },
  ayarlar: { rota: '/ayarlar/hesap', not: 'varsayılan adım: hesap' },
  kaynaklar: { rota: '/kaynaklar' },
  hukuki: { rota: '/aydinlatma-metni', not: 'varsayılan adım: aydınlatma' },
  sirketler: { rota: '/sirketler' },
  davet: { rota: `/davet#token=e2e${'A'.repeat(40)}` },
  'abonelikten-cik': { rota: `/abonelikten-cik/e2e${'A'.repeat(40)}` },
  icin: { rota: '/kulupler-icin', not: 'varsayılan adım: kulüp' },
  'kulup-sky-lab': { rota: `/kulupler/${UNCLAIMED_CLUB_SLUG}`, not: 'sahiplenilmemiş kulüp' },
};

const PANEL: Readonly<Record<string, Eslem>> = {
  'genel-bakis': { rota: SIRKET },
  sonuclar: { rota: `${SIRKET}/sonuclar` },
  gonderiler: { rota: `${SIRKET}/duyurular` },
  // Org panelinde kayıt kimliği yerine org'un kendi kimliği: taklit sahipliği ona çevirir (`adoptOrg`).
  gonderim: { rota: `${SIRKET}/duyurular/gonderimler/${COMPANY_ID}` },
  kitle: { rota: `${SIRKET}/duyurular/kitleler/${COMPANY_ID}` },
  siparis: { rota: `${SIRKET}/siparisler/${COMPANY_ID}` },
  'faz2-kesif': { rotaYok: 'Faz 2 yer tutucusu (kodlanmaz)' },
  paketler: { rota: `${SIRKET}/teklifler` },
  paket: { rota: `${SIRKET}/teklifler/${COMPANY_ID}` },
  sepet: { rota: `${SIRKET}/sepet` },
  siparisler: { rota: `${SIRKET}/siparisler` },
  haklar: { rota: `${SIRKET}/haklar` },
  // Varsayılan hâl "dolu" = hedefli kitle seçili (`yeni` herkese açık hâl).
  'duyuru-yaz': { rota: `${SIRKET}/duyurular/hedefli` },
  kesif: { rota: `${SIRKET}/kesif` },
  aday: { rota: `${SIRKET}/kesif/${ANON_PROFILE_ID}` },
  'iletisim-talepleri': { rota: `${SIRKET}/kesif/iletisim-talepleri` },
  mesajlar: { rota: `${SIRKET}/konusmalar` },
  iadeler: { rota: `${SIRKET}/iade-talepleri` },
  'erisim-verenler': { rota: `${SIRKET}/kesif/erisim-verenler` },
  finans: { rota: `${SIRKET}/faturalar` },
  ayarlar: { rota: `${SIRKET}/profil`, not: 'varsayılan adım: profil' },
  basvuru: { rota: '/sirket/yeni' },
};

/**
 * Tasarımı olmayan kurum panelleri (WEB-124): kulüp, üniversite ve yönetim panellerinden temsilci ekranlar (sınıfsız
 * başlık ve taban öğe stilinin en çok göründüğü sayfalar). Hedef görüntü yok; önce/sonra karşılaştırması için. Yol
 * kalıbı e2e rota envanterinin parametreleriyle dolar; anahtar `kurum-<kalıp>` (`npm run shots -- -g kurum-`).
 */
const KURUM: readonly string[] = [
  '/kulup/[org]',
  '/kulup/[org]/uyeler',
  '/kulup/[org]/profil',
  '/kulup/[org]/odemeler',
  '/kulup/[org]/satislar/[siparis]',
  '/kulup/[org]/etkinlikler/[etkinlik]/form',
  '/universite/[org]',
  '/universite/[org]/teklif-onaylari',
  '/universite/[org]/odemeler/alacaklilar/[alacakli]',
  '/admin/kullanicilar/[kullanici]',
  '/admin/kuruluslar/[kurulus]',
  '/admin/katalog/teklifler',
  '/admin/moderasyon/inceleme',
  '/admin/finans/faturalar',
  '/admin/finans/iadeler',
  '/admin/finans/kuruluslar/[kurulus]/alacaklilar/[alacakli]',
];

export const ESLEMLER: Readonly<Record<Yuzey, Readonly<Record<string, Eslem>>>> = {
  site: SITE,
  panel: PANEL,
};

export const TEMALAR: readonly Tema[] = ['beyaz', 'gece'];
export const GENISLIKLER: Readonly<Record<Yuzey, readonly number[]>> = {
  site: [1280, 360],
  panel: [1280],
};
/** Görüntü penceresinin yüksekliği (tam sayfa çekilir; yalnız ilk düzeni etkiler). */
export const YUKSEKLIK: Readonly<Record<number, number>> = { 1280: 800, 360: 740 };

/** Yalnız ürün öncelikleri çekilir; "Faz 2" ekranları atlanır. */
const ONCELIKLER = new Set(['P0', 'P1', 'P2']);

export type Ekran = {
  yuzey: Yuzey;
  anahtar: string;
  ad: string;
  oncelik: string;
  kullanici: Kullanici;
  /** Çekilecek rota; yoksa `atla` gerekçesi. */
  rota?: string;
  atla?: string;
  not?: string;
  /** Hedef görüntülerin mutlak yolları (`<ekran>--<tema>-<genişlik>.jpg`). */
  hedefler: string[];
};

type JsonEkran = {
  anahtar: string;
  ad: string;
  oncelik: string;
  goruntuler?: string[];
  haller?: { kullanici?: { varsayilan?: string } };
};

/** Prototipin varsayılan kullanıcısı → oturum: panelde "oturum" yönetici, sitede "ogrenci"; yoksa anonim. */
function kullaniciOf(yuzey: Yuzey, varsayilan: string | undefined): Kullanici {
  if (yuzey === 'panel') return 'yonetici';
  return varsayilan === 'ogrenci' ? 'ogrenci' : 'anonim';
}

/**
 * `koro-design` kökündeki `teslim/<yüzey>/ekranlar.json`'dan ekran listesi (eşlemesiz ekran da listede, atlanır),
 * ardından hedefsiz kurum paneli ekranları (`KURUM`).
 */
export function ekranlariYukle(tasarimKoku: string): Ekran[] {
  const kurum = KURUM.map((desen): Ekran => ({
    yuzey: 'panel',
    anahtar: `kurum-${desen.replace(/[[\]]/g, '').split('/').filter(Boolean).join('-')}`,
    ad: desen,
    oncelik: 'kurum',
    kullanici: 'yonetici',
    rota: fillPattern(desen, routeParam),
    hedefler: [],
  }));
  const tasarim = (['site', 'panel'] as const).flatMap((yuzey) => {
    const dosya = path.join(tasarimKoku, 'teslim', yuzey, 'ekranlar.json');
    const { ekranlar } = JSON.parse(readFileSync(dosya, 'utf8')) as { ekranlar: JsonEkran[] };
    return ekranlar.map((e): Ekran => {
      const eslem = ESLEMLER[yuzey][e.anahtar];
      const ortak = {
        yuzey,
        anahtar: e.anahtar,
        ad: e.ad,
        oncelik: e.oncelik,
        kullanici: kullaniciOf(yuzey, e.haller?.kullanici?.varsayilan),
        hedefler: (e.goruntuler ?? []).map((g) => path.join(tasarimKoku, g)),
      };
      if (!ONCELIKLER.has(e.oncelik)) return { ...ortak, atla: `öncelik ${e.oncelik}: çekilmez` };
      if (!eslem) return { ...ortak, atla: 'rota yok: e2e-shots/ekranlar.ts eşlemesi eksik' };
      if ('rotaYok' in eslem) return { ...ortak, atla: `rota yok: ${eslem.rotaYok}` };
      return { ...ortak, rota: eslem.rota, not: eslem.not };
    });
  });
  return [...tasarim, ...kurum];
}

/** Hedefle aynı kök ad: `<ekran>--<tema>-<genişlik>`. */
export function gorselAdi(anahtar: string, tema: Tema, genislik: number): string {
  return `${anahtar}--${tema}-${genislik}`;
}
