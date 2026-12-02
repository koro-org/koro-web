/**
 * Bileşen önizlemesinin örnek verisi (WEB-093). Gerçek kişi ya da kurum verisi değil; tablo sıralamasını (Türkçe
 * harfler, sayı, tarih) ve boş/yükleniyor hâllerini göstermek için. Arayüz metinleri `componentPreview.*` çevirisinde.
 */
export type SampleSource = {
  id: string;
  name: string;
  kind: 'website' | 'instagram' | 'rss';
  status: 'active' | 'paused' | 'failed';
  events: number;
  lastRun: string;
  mine: boolean;
};

export const SAMPLE_SOURCES: readonly SampleSource[] = [
  {
    id: '0b6f0c1e-1d1a-4a39-9b8e-0c8d1f6c0001',
    name: 'Robotik Kulübü',
    kind: 'website',
    status: 'active',
    events: 14,
    lastRun: '2026-11-30T09:15:00Z',
    mine: true,
  },
  {
    id: '0b6f0c1e-1d1a-4a39-9b8e-0c8d1f6c0002',
    name: 'Çevre Topluluğu',
    kind: 'instagram',
    status: 'active',
    events: 6,
    lastRun: '2026-12-01T18:40:00Z',
    mine: false,
  },
  {
    id: '0b6f0c1e-1d1a-4a39-9b8e-0c8d1f6c0003',
    name: 'İşletme Kulübü',
    kind: 'rss',
    status: 'paused',
    events: 0,
    lastRun: '2026-11-12T07:00:00Z',
    mine: true,
  },
  {
    id: '0b6f0c1e-1d1a-4a39-9b8e-0c8d1f6c0004',
    name: 'Şehir Etkinlikleri',
    kind: 'website',
    status: 'failed',
    events: 31,
    lastRun: '2026-12-02T05:05:00Z',
    mine: false,
  },
  {
    id: '0b6f0c1e-1d1a-4a39-9b8e-0c8d1f6c0005',
    name: 'Ağaç Dikme Gönüllüleri',
    kind: 'instagram',
    status: 'active',
    events: 9,
    lastRun: '2026-11-28T12:30:00Z',
    mine: false,
  },
];

export const SAMPLE_APPLICATIONS = [
  { id: 'a1', club: 'Robotik Kulübü', status: 'pending' },
  { id: 'a2', club: 'Çevre Topluluğu', status: 'approved' },
  { id: 'a3', club: 'İşletme Kulübü', status: 'rejected' },
] as const;

export const SAMPLE_STATS = { pending: 12, week: 48, clubs: 230 } as const;
