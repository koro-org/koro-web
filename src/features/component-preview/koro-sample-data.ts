import type { EtkinlikKartiVerisi } from '@/components/koro/etkinlik-karti';
import type { KulupKartiVerisi, UniversiteKutusuVerisi } from '@/components/koro/kulup-karti';

/**
 * Keşif bileşenlerinin örnek verisi (WEB-097, `/bilesenler`). Gerçek kişi, kulüp ya da gönderi değil. Afişler `data:`
 * SVG (CSP `img-src` `data:`'ya izin verir; public medya origin'i önizlemede gerekmez): biri dikey 4:5, biri yatay
 * 16:9, kare çerçevede kırpılmadan (`object-contain`) nasıl oturduklarını göstermek için. "Şimdi" sabit: rozetler
 * (Bugün, Yeni) her gün aynı görünür.
 */
export const SAMPLE_NOW = new Date('2026-12-04T09:00:00+03:00');
const TZ = 'Europe/Istanbul';

function poster(width: number, height: number, background: string, accent: string): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">` +
    `<rect width="${width}" height="${height}" fill="${background}"/>` +
    `<circle cx="${width * 0.3}" cy="${height * 0.3}" r="${Math.min(width, height) * 0.18}" fill="${accent}"/>` +
    `<rect x="${width * 0.1}" y="${height * 0.62}" width="${width * 0.8}" height="${height * 0.08}" rx="${height * 0.02}" fill="#FFFFFF"/>` +
    `<rect x="${width * 0.1}" y="${height * 0.76}" width="${width * 0.5}" height="${height * 0.05}" rx="${height * 0.02}" fill="#FFFFFF"/>` +
    `</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export const SAMPLE_EVENTS: readonly EtkinlikKartiVerisi[] = [
  {
    id: 'ornek-1',
    kind: 'koro',
    href: '/bilesenler#ornek-1',
    title: 'Robotik Atölyesi: İlk Kolunu Yap',
    startsAt: '2026-12-04T19:00:00+03:00',
    timeZone: TZ,
    organizer: { name: 'Robotik Kulübü', university: 'YTÜ' },
    place: 'Davutpaşa, B-Blok',
    imageUrl: poster(400, 500, '#6C3BF5', '#FFD23F'),
    free: true,
  },
  {
    id: 'ornek-2',
    kind: 'imported',
    href: '/bilesenler#ornek-2',
    title: 'Kariyer Söyleşisi: Mezunlar Anlatıyor ve Sorularınızı Yanıtlıyor',
    startsAt: '2026-12-06T14:00:00+03:00',
    timeZone: TZ,
    organizer: { name: 'Çevre Topluluğu', university: 'ODTÜ' },
    place: 'Kültür ve Kongre Merkezi',
    coverSeed: 'cevre-toplulugu',
    addedAt: '2026-12-04T06:00:00+03:00',
    source: {
      kind: 'instagram',
      handle: 'ornekkulup',
      url: 'https://www.instagram.com/p/ornek/',
      publishedAt: '2026-11-28T12:00:00+03:00',
    },
  },
  {
    id: 'ornek-3',
    kind: 'imported',
    href: '/bilesenler#ornek-3',
    title: 'Bahar Şenliği Gönüllü Buluşması',
    startsAt: '2026-12-07T00:00:00+03:00',
    allDay: true,
    timeZone: TZ,
    organizer: { name: 'Öğrenci Konseyi' },
    imageUrl: poster(1600, 900, '#2443D9', '#FF6B3D'),
    source: { kind: 'web', host: 'ornek.edu.tr', url: 'https://ornek.edu.tr/duyuru/1' },
  },
  {
    id: 'ornek-4',
    kind: 'koro',
    href: '/bilesenler#ornek-4',
    title: 'Satranç Turnuvası',
    startsAt: '2026-12-09T18:30:00+03:00',
    timeZone: TZ,
    organizer: { name: 'Satranç Kulübü', university: 'İTÜ' },
    online: true,
    coverSeed: 'satranc-kulubu',
    spotsLeft: 3,
  },
  {
    id: 'ornek-5',
    kind: 'koro',
    href: '/bilesenler#ornek-5',
    title: 'Fotoğraf Yürüyüşü',
    startsAt: '2026-12-10T10:00:00+03:00',
    timeZone: TZ,
    organizer: { name: 'Fotoğrafçılık Kulübü', university: 'BOUN' },
    place: 'Rumeli Hisarı',
    coverSeed: 'fotograf-kulubu',
    cancelled: true,
  },
];

export const SAMPLE_CLUBS: readonly KulupKartiVerisi[] = [
  {
    id: 'kulup-1',
    href: '/bilesenler#kulup-1',
    name: 'Robotik Kulübü',
    category: 'Teknoloji',
    university: 'YTÜ',
    description: 'Haftalık atölyeler, yarışma takımları ve açık laboratuvar saatleri.',
    verified: true,
    followers: 1240,
  },
  {
    id: 'kulup-2',
    href: '/bilesenler#kulup-2',
    name: 'Çevre Topluluğu',
    category: 'Sosyal sorumluluk',
    university: 'ODTÜ',
    followers: 312,
  },
];

export const SAMPLE_UNIVERSITIES: readonly UniversiteKutusuVerisi[] = [
  {
    id: 'uni-1',
    href: '/bilesenler#uni-1',
    name: 'Yıldız Teknik Üniversitesi',
    shortName: 'YTÜ',
    upcomingEvents: 42,
  },
  {
    id: 'uni-2',
    href: '/bilesenler#uni-2',
    name: 'Orta Doğu Teknik Üniversitesi',
    upcomingEvents: 0,
  },
];

export const SAMPLE_FILTER_UNIVERSITIES = [
  { value: 'ytu', label: 'Yıldız Teknik Üniversitesi' },
  { value: 'odtu', label: 'Orta Doğu Teknik Üniversitesi' },
] as const;

export const SAMPLE_FILTER_CATEGORIES = [
  { value: 'kariyer', label: 'Kariyer' },
  { value: 'teknoloji', label: 'Teknoloji' },
] as const;
