// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { CompanyStats, SponsoredEventDTO } from '@/lib/api/generated/model';
import { orgPanelPaths } from '@/lib/routes';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

import { siparisDurumlari } from './order-summary';
import { DuyuruEtkisi, KalanHaklar } from './results';
import { SonucDonemi } from './results-period';
import { SponsorlukTablosu } from './sponsorship';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0192f0a4-1111-7000-8000-000000000001';
const EVENT = '0192f0a4-1111-7000-8000-0000000000e1';
const P = orgPanelPaths('company', ORG);
const S = tr.company.insights.sonuclar;

const EV: SponsoredEventDTO = {
  event_id: EVENT,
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
};

const STATS: CompanyStats = {
  range: { from: '2026-11-03', to: '2026-12-02' },
  audience: { active_segments: 0, segments: [] },
  posts: { published: 6, targeted: 3, likes: 184, saves: 41 },
  dispatches: {
    count: 3,
    by_status: [],
    eligible: { below_threshold: false, count: 2400 },
    sent: { below_threshold: false, count: 1800 },
  },
  contact_requests: { sent: 14, by_status: [], acceptance_rate: 0.5 },
  package: [
    { feature: 'targeted_post', total: 4, used: 3, remaining: 1 },
    { feature: 'targeted_dispatch', total: 5, used: 3, remaining: 2 },
    { feature: 'contact_request', total: 30, used: 14, remaining: 16 },
    {
      feature: 'discovery_access',
      total: 1,
      used: 1,
      remaining: 0,
      access_until: '2027-02-28T20:59:59Z',
    },
  ],
  sponsorship: {
    orders: 2,
    by_status: [],
    lines: 5,
    by_fulfillment: [],
    delivered: 1,
    awaiting_delivery: 1,
    awaiting_confirmation: 3,
    event_count: 3,
    events: [
      EV,
      {
        ...EV,
        event_id: '0192f0a4-1111-7000-8000-0000000000e2',
        title: '',
        held: false,
        has_evidence: false,
        evidence_rejected: 0,
        participation: null,
      },
    ],
  },
};

/** Elemanın tam metni (iç içe niteleyici parçalarıyla). */
const tamMetin = (text: string) => (_: string, el: Element | null) =>
  el?.textContent === text && Array.from(el.children).every((c) => c.textContent !== text);

describe('Sonuçlar v1.2 (WEB-169)', () => {
  it('dönem seçici: yalnız dönem (GET `donem`), sıra 30/7/90; demografik alan ve (JS açıkken) Uygula yok', () => {
    renderWithProviders(<SonucDonemi period="7" />);
    const form = screen.getByRole('form', { name: S.donem });
    expect(form.getAttribute('method')).toBe('get');
    const select = within(form).getByRole('combobox', { name: S.donem }) as HTMLSelectElement;
    expect(select.name).toBe('donem');
    expect(select.value).toBe('7');
    expect(Array.from(select.options).map((o) => o.value)).toEqual(['30', '7', '90']);
    // WEB-195: "Uygula" yalnız `<noscript>`te (`suzgec-gonder.test.tsx`).
    expect(within(form).queryByRole('button')).toBeNull();
    expect(within(form).getAllByRole('combobox')).toHaveLength(1);
  });

  it('sponsorluk tek tablo: etkinlik (düzenleyen · tarih), teslim x / y, kanıt, katılım tahmini, Siparişleri gör', () => {
    renderWithProviders(
      <SponsorlukTablosu sponsorship={STATS.sponsorship} orders={P.company.orders} admin />,
    );
    const section = screen.getByRole('region', { name: S.sponsorluk });
    // Kartlar/Tablo anahtarı ve özet kutuları v1.2'de yok.
    expect(within(section).queryByRole('tablist')).toBeNull();
    expect(within(section).queryByRole('article')).toBeNull();
    const table = within(section).getByRole('table');
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Etkinlik', 'Teslim', 'Kanıt', 'Katılım tahmini', 'Siparişleri gör']);
    const [, row, okunamayan] = within(table).getAllByRole('row');
    const satir = within(row!);
    expect(satir.getByRole('rowheader').textContent).toBe('ARTLAB 2026Sky Lab · 27 Kasım 2026');
    expect(satir.getByText('1 / 2')).toBeTruthy();
    expect(satir.getByText('1 reddedildi')).toBeTruthy();
    expect(satir.getByText(tamMetin('Kayıt yaklaşık 600 · giriş yaklaşık 350'))).toBeTruthy();
    expect(
      satir.getByRole('link', { name: 'ARTLAB 2026: siparişleri gör' }).getAttribute('href'),
    ).toBe(`${P.company.orders}?etkinlik=${EVENT}`);
    const ikinci = within(okunamayan!);
    expect(ikinci.getByRole('rowheader').textContent).toContain('Etkinlik bilgisi yüklenemedi');
    expect(ikinci.getByText('Yok')).toBeTruthy();
    expect(ikinci.getByText('Etkinlik henüz yapılmadı')).toBeTruthy();
    expect(within(section).getByText('İlk 2 etkinlik gösteriliyor (toplam 3).')).toBeTruthy();
  });

  it('sipariş özeti (R-008 E11): bütün durumlar sabit sırayla, Go’nun sırası değişse de aynı metin', () => {
    const durumlar = [
      { key: 'completed', count: 1 },
      { key: 'in_fulfilment', count: 1 },
    ];
    const metinler = [durumlar, [...durumlar].reverse()].map((order_statuses) => {
      const { unmount } = renderWithProviders(
        <SponsorlukTablosu
          sponsorship={{ ...STATS.sponsorship, events: [{ ...EV, orders: 2, order_statuses }] }}
          orders={P.company.orders}
          admin={false}
        />,
      );
      const hucre = screen.getByText('1 / 2').parentElement!.textContent;
      unmount();
      return hucre;
    });
    expect(metinler).toEqual([
      '1 / 22 sipariş · 1 teslim sürüyor · 1 tamamlandı',
      '1 / 22 sipariş · 1 teslim sürüyor · 1 tamamlandı',
    ]);
    // Tek durum kısa kalır; sipariş yoksa özet yok.
    renderWithProviders(
      <SponsorlukTablosu
        sponsorship={{
          ...STATS.sponsorship,
          events: [
            { ...EV, orders: 2, order_statuses: [{ key: 'completed', count: 2 }] },
            {
              ...EV,
              event_id: '0192f0a4-1111-7000-8000-0000000000e3',
              orders: 0,
              order_statuses: [],
            },
          ],
        }}
        orders={P.company.orders}
        admin={false}
      />,
    );
    expect(screen.getByText('2 sipariş · tamamlandı')).toBeTruthy();
    expect(screen.queryAllByText(/sipariş ·/)).toHaveLength(1);
  });

  it('sipariş durumları saf sıralama: yaşam döngüsü sırası, 0 düşer, tekrar toplanır, bilinmeyen sonda', () => {
    const girdi = [
      { key: 'zz_new', count: 1 },
      { key: 'refunded', count: 1 },
      { key: 'awaiting_payment', count: 0 },
      { key: 'paid', count: 2 },
      { key: 'aa_new', count: 1 },
      { key: 'paid', count: 1 },
    ];
    const beklenen = [
      { key: 'paid', count: 3 },
      { key: 'refunded', count: 1 },
      { key: 'aa_new', count: 1 },
      { key: 'zz_new', count: 1 },
    ];
    expect(siparisDurumlari(girdi)).toEqual(beklenen);
    expect(siparisDurumlari([...girdi].reverse())).toEqual(beklenen);
  });

  it('Siparişleri gör yalnız yöneticide', () => {
    renderWithProviders(
      <SponsorlukTablosu sponsorship={STATS.sponsorship} orders={P.company.orders} admin={false} />,
    );
    expect(screen.queryByRole('link', { name: /siparişleri gör/ })).toBeNull();
    expect(screen.getAllByRole('columnheader')).toHaveLength(4);
  });

  it('duyuru etkisi: beğeni, kaydetme, bildirimin ulaştığı ("en az"); ana sayfanın sayıları tekrar etmez', () => {
    const { unmount } = renderWithProviders(<DuyuruEtkisi stats={STATS} />);
    const section = screen.getByRole('region', { name: S.duyuruEtkisi });
    const deger = (ad: string) =>
      within(section).getByText(ad, { selector: 'dt' }).nextElementSibling?.textContent;
    expect(deger('Beğeni')).toBe('184');
    expect(deger('Kaydetme')).toBe('41');
    expect(deger(S.ulasan)).toBe('en az 1.800 öğrenci');
    expect(within(section).getAllByRole('term')).toHaveLength(3);
    expect(within(section).queryByText('Yayımlanan')).toBeNull();
    unmount();
    renderWithProviders(
      <DuyuruEtkisi
        stats={{
          ...STATS,
          dispatches: { ...STATS.dispatches, sent: { below_threshold: true, count: null } },
        }}
      />,
    );
    expect(screen.getByText('10’dan az öğrenci')).toBeTruthy();
  });

  it('kalan haklar: dört satır "x / y, kalan n", süreli hakta bitiş; Hakları gör yalnız verilirse', () => {
    const { unmount } = renderWithProviders(
      <KalanHaklar stats={STATS} haklar={P.company.entitlements} />,
    );
    const section = screen.getByRole('region', { name: S.kalanHaklar });
    const satirlar = within(section).getAllByRole('listitem');
    expect(satirlar).toHaveLength(4);
    expect(satirlar[0]!.textContent).toBe('Hedefli duyuru3 / 4, kalan 1');
    expect(within(satirlar[3]!).getByText('28 Şubat 2027 tarihine kadar')).toBeTruthy();
    expect(within(section).getByRole('link', { name: S.haklariGor }).getAttribute('href')).toBe(
      P.company.entitlements,
    );
    unmount();
    const { container } = renderWithProviders(<KalanHaklar stats={{ ...STATS, package: [] }} />);
    expect(container.textContent).toBe('');
    renderWithProviders(<KalanHaklar stats={STATS} />);
    expect(screen.queryByRole('link', { name: S.haklariGor })).toBeNull();
  });
});
