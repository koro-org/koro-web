// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { statsPeriod } from '@/features/stats/range';
import type { CompanyStats } from '@/lib/api/generated/model';
import { orgPanelPaths } from '@/lib/routes';
import { renderWithProviders } from '@/test/render';

import { FiltreBosKarti, GonderimKarti, KitleKarti, PaketKarti, TalepKarti } from './cards';
import { hasNoInsights, ordered } from './model';
import { SponsorlukSonuclari } from './sponsorship';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0192f0a4-1111-7000-8000-000000000001';
const P = orgPanelPaths('company', ORG);
const RANGE = { from: '2026-11-03', to: '2026-12-02' };

const STATS: CompanyStats = {
  range: RANGE,
  audience: {
    active_segments: 4,
    segments: [
      {
        segment_id: 's1',
        name: 'Kariyer kulübü üyeleri',
        estimate: { below_threshold: false, count: 3400 },
      },
      {
        segment_id: 's2',
        name: 'Sabancı 1. sınıf',
        estimate: { below_threshold: true, count: null },
      },
    ],
  },
  posts: { published: 6, targeted: 3, likes: 184, saves: 41 },
  dispatches: {
    count: 3,
    by_status: [
      { key: 'completed', count: 2 },
      { key: 'scheduled', count: 1 },
    ],
    eligible: { below_threshold: false, count: 2400 },
    sent: { below_threshold: false, count: 1800 },
  },
  contact_requests: {
    sent: 14,
    by_status: [
      { key: 'accepted', count: 5 },
      { key: 'pending', count: 3 },
    ],
    acceptance_rate: 0.5,
  },
  package: [
    { feature: 'contact_request', total: 30, used: 14, remaining: 16 },
    { feature: 'targeted_post', total: 4, used: 3, remaining: 1 },
  ],
  sponsorship: {
    orders: 2,
    by_status: [],
    lines: 5,
    by_fulfillment: [
      { key: 'marked', count: 3 },
      { key: 'pending', count: 1 },
      { key: 'fulfilled', count: 1 },
    ],
    delivered: 1,
    awaiting_delivery: 1,
    awaiting_confirmation: 3,
    event_count: 1,
    events: [
      {
        event_id: '0192f0a4-1111-7000-8000-0000000000e1',
        title: 'ARTLAB 2026',
        held: true,
        status: 'completed',
        starts_at: '2026-11-27T09:00:00Z',
        organizer_org_id: '0192f0a4-1111-7000-8000-0000000000c1',
        organizer_name: 'Sky Lab',
        organizer_kind: 'club',
        orders: 1,
        order_statuses: [{ key: 'in_fulfilment', count: 1 }],
        lines: 2,
        by_fulfillment: [
          { key: 'marked', count: 1 },
          { key: 'fulfilled', count: 1 },
        ],
        delivered: 1,
        has_evidence: true,
        evidence_attached: 2,
        evidence_rejected: 1,
        last_ordered_at: '2026-11-06T08:45:00Z',
        participation: {
          registered: { below_threshold: false, count: 600 },
          checked_in: { below_threshold: false, count: 350 },
        },
      },
    ],
  },
};

/** Elemanın tam metni (iç içe vurgu ve niteleyici parçalarıyla). */
const heading = (name: RegExp) => screen.getByRole('heading', { name });

describe('içgörü modeli (saf)', () => {
  it('KeyCount doğal sıraya, eksik 0; içgörüsüz dönem', () => {
    expect(ordered([{ key: 'b', count: 2 }], ['a', 'b'] as const)).toEqual([
      { key: 'a', count: 0 },
      { key: 'b', count: 2 },
    ]);
    expect(hasNoInsights(STATS)).toBe(false);
    expect(
      hasNoInsights({
        ...STATS,
        audience: { active_segments: 0, segments: [] },
        posts: { published: 0, targeted: 0, likes: 0, saves: 0 },
        dispatches: { ...STATS.dispatches, count: 0 },
        contact_requests: { sent: 0, by_status: [], acceptance_rate: null },
        package: [],
        sponsorship: { ...STATS.sponsorship, orders: 0, lines: 0, events: [] },
      }),
    ).toBe(true);
  });

  it('dönem: donem=7|30|90 Go sorgusuna (bugün dahil), eski baslangic/bitis "ozel", bozuk değer varsayılan + uyarı', () => {
    expect(statsPeriod({ donem: '7' }, '2026-12-16')).toEqual({
      query: { from: '2026-12-10', to: '2026-12-16' },
      invalid: false,
      period: '7',
    });
    expect(statsPeriod({}, '2026-12-16')).toEqual({ query: {}, invalid: false, period: '30' });
    expect(statsPeriod({ donem: '45' }, '2026-12-16')).toMatchObject({
      invalid: true,
      period: '30',
    });
    expect(statsPeriod({ baslangic: '2026-12-01' }, '2026-12-16').period).toBe('ozel');
  });
});

describe('içgörü kartları', () => {
  it('tek etkin kitlede temsili grafik yerine ad, son tahmin ve tarih gösterir', () => {
    const audience = {
      active_segments: 1,
      segments: [
        {
          segment_id: 's1',
          name: 'Kariyer kulübü üyeleri',
          estimate: { below_threshold: false, count: 90 },
          counted_at: '2026-12-18T23:00:00Z',
        },
      ],
    };
    renderWithProviders(<KitleKarti on="t" stats={{ ...STATS, audience }} />);
    expect(heading(/1 etkin kitle · yaklaşık 90 öğrenci/)).toBeTruthy();
    expect(screen.getByText(/Kariyer kulübü üyeleri/)).toBeTruthy();
    expect(screen.getByText('19 Ara 2026')).toBeTruthy();
    expect(screen.queryByRole('figure')).toBeNull();
  });

  it('ana sayfadaki kalan hak metni ölçerle aynıdır', () => {
    renderWithProviders(
      <PaketKarti
        on="t"
        stats={{
          ...STATS,
          package: [{ feature: 'targeted_post', total: 5, used: 1, remaining: 4 }],
        }}
      />,
    );
    expect(heading(/Hedefli gönderi hakkından 4 tanesi kaldı/)).toBeTruthy();
    expect(screen.getByText('Kalan 4 / 5')).toBeTruthy();
  });

  it('cümleler sözleşmenin sayılarıyla: "en az", "yaklaşık", oran yüzde; eşik altı "10’dan az"', () => {
    renderWithProviders(
      <>
        <GonderimKarti on="t" stats={STATS} href={P.dispatches} kapsam durumlar />
        <TalepKarti on="t" stats={STATS} kapsam={false} />
        <KitleKarti on="t" stats={STATS} />
        <PaketKarti on="t" stats={STATS} />
      </>,
    );
    expect(heading(/^Gönderimlerin ulaştığı öğrenci: en az 1\.800\.$/)).toBeTruthy();
    expect(heading(/^İletişim taleplerinin kabul oranı %50\.$/)).toBeTruthy();
    expect(heading(/^4 etkin kitlen var; en büyüğü yaklaşık 3\.400 öğrenci\.$/)).toBeTruthy();
    // Hedefli gönderi hakkı öncelikli (prototip cümlesi).
    expect(heading(/^Hedefli gönderi hakkından 1 tanesi kaldı\.$/)).toBeTruthy();
    expect(screen.getByText('Demografik filtre uygulanır')).toBeTruthy();
    expect(screen.getByText('Demografik filtre uygulanmaz')).toBeTruthy();
    expect(screen.getAllByText('10’dan az').length).toBeGreaterThan(0);
    // Eylemsiz kart bağlantı çizmez.
    expect(screen.queryByRole('link', { name: 'Talepleri gör' })).toBeNull();
  });

  it('kabul oranı yoksa veri yok cümlesi; filtre-boş hâli', () => {
    renderWithProviders(
      <>
        <TalepKarti
          on="t"
          stats={{
            ...STATS,
            contact_requests: { ...STATS.contact_requests, acceptance_rate: null },
          }}
        />
        <FiltreBosKarti on="t" ad="kitle" etiket="Kitleler" temizle={P.company.results} />
      </>,
    );
    expect(heading(/Kabul oranı için veri yok/)).toBeTruthy();
    expect(screen.getByText('Bu filtreyle kayıt yok.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Filtreleri temizle' }).getAttribute('href')).toBe(
      P.company.results,
    );
  });

  it('sponsorluk sonuçları: özet, kart, tablo; Siparişleri gör yalnız yöneticide', () => {
    const { unmount } = renderWithProviders(
      <SponsorlukSonuclari sponsorship={STATS.sponsorship} orders={P.company.orders} admin />,
    );
    const section = screen.getByRole('region', { name: 'Sponsorluk sonuçları' });
    expect(
      within(section).getByRole('tab', { name: 'Kartlar' }).getAttribute('aria-selected'),
    ).toBe('true');
    const kart = within(section).getByRole('article', { name: 'ARTLAB 2026' });
    expect(
      within(kart).getByText(
        (_, el) => el?.tagName === 'P' && el.textContent === 'Teslim edilen kalem: 1 / 2.',
      ),
    ).toBeTruthy();
    expect(within(kart).getByText('1 reddedildi')).toBeTruthy();
    expect(
      within(kart).getByRole('link', { name: 'ARTLAB 2026: siparişleri gör' }).getAttribute('href'),
    ).toBe(`${P.company.orders}?etkinlik=0192f0a4-1111-7000-8000-0000000000e1`);
    unmount();
    renderWithProviders(
      <SponsorlukSonuclari
        sponsorship={STATS.sponsorship}
        orders={P.company.orders}
        admin={false}
      />,
    );
    expect(screen.queryByRole('link', { name: /siparişleri gör/ })).toBeNull();
  });
});
