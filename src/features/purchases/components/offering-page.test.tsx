// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { OfferingApprovalDTO, OfferingCardDTO, OfferingDTO } from '@/lib/api/generated/model';
import { renderWithProviders } from '@/test/render';

import { OfferingFilter } from './offering-filter';
import { OfferingListView } from './offering-list';
import { OfferingPurchase, OfferingSummary } from './offering-page';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const orgId = '0190a000-0000-7000-8000-00000000c001';
/** 8 Mayıs 2027 13:00 Türkiye saati. */
const NOW = Date.parse('2027-05-08T10:00:00Z');
const path = `/sirket/${orgId}/teklifler`;
const card: OfferingCardDTO = {
  currency: 'TRY',
  offering_id: '0190a000-0000-7000-8000-00000000f001',
  title: 'Bahar şenliği standı',
  quantity_remaining: 9,
  seller: { org_id: 'club', kind: 'club', name: 'Kariyer Kulübü' },
  service: {
    service_id: 'stand',
    category: 'booth',
    code: 'booth',
    fulfillment_type: 'event_bound',
    name: 'Stant',
  },
  status: 'active',
  unit_price_amount: 10000,
  vat_rate_bp: 2000,
};

describe('şirket paketleri', () => {
  it('dar ekranda yalnız kapalı bölümdeki ölçütleri sayar, bağlantıda ve GET formunda seçimleri korur', async () => {
    const values = {
      kategori: 'booth',
      universite: 'u1',
      fiyat: '250',
      ara: 'bahar',
      sirala: 'unit_price_amount',
    };
    renderWithProviders(
      <OfferingFilter
        path={path}
        values={values}
        universities={[{ universityId: 'u1', name: 'ODTÜ' }]}
      />,
    );
    const form = screen.getByRole('search') as HTMLFormElement;
    expect(form.method).toBe('get');
    const toggle = screen.getByText('Filtreler (3)');
    const disclosure = toggle.closest('details')!;
    expect(disclosure.open).toBe(false);
    expect(screen.getByRole('searchbox').closest('details')).toBeNull();
    expect(screen.getByLabelText('Sıralama').closest('details')).toBeNull();
    expect(Object.fromEntries(new FormData(form))).toEqual(values);
    const remove = screen.getByRole('link', { name: 'Stant filtresini kaldır' });
    const href = new URL(remove.getAttribute('href')!, 'https://example.test');
    expect(Object.fromEntries(href.searchParams)).toEqual({
      universite: 'u1',
      fiyat: '250',
      ara: 'bahar',
      sirala: 'unit_price_amount',
    });
    await userEvent.setup().click(toggle);
    expect(disclosure.open).toBe(true);
    const filters = screen.getByRole('group', { name: 'Filtre' });
    expect(toggle.getAttribute('aria-controls')).toBe(filters.id);
    expect(within(filters).getByLabelText('Üniversite')).toBeTruthy();
    expect(within(filters).getByLabelText(/En yüksek fiyat/)).toBeTruthy();
    expect(within(filters).getByRole('link', { name: 'Stant' }).getAttribute('aria-current')).toBe(
      'true',
    );
  });

  it('kartlarda yalnız birim fiyatı, KDV oranını ve ek bedelin hangi adımda belli olacağını gösterir', () => {
    const second = { ...card, offering_id: 'ikinci', title: 'Atölye', unit_price_amount: 25000 };
    renderWithProviders(
      <OfferingListView
        orgId={orgId}
        first={{ items: [card, second] }}
        filter={{}}
        filtered={false}
        clearHref={path}
        now={NOW}
      />,
    );
    const cards = screen.getAllByRole('article');
    expect(cards[0]!.textContent).toContain('₺100,00');
    expect(cards[1]!.textContent).toContain('₺250,00');
    for (const item of cards) {
      expect(item.textContent).toContain('Birim fiyat · KDV hariç (%20)');
      expect(item.textContent).toContain(
        'Varsa alıcı hizmet bedeli paket sayfasında ve sepette görünür. Tutar sipariş verilince kesinleşir.',
      );
      expect(item.textContent).not.toMatch(/ücretsiz|₺0,00|₺6,00/i);
    }
  });

  it('kartta satış açılışını yalnız açılmadan önce, bitişi gün ve saatle gösterir (E12)', () => {
    const later = {
      ...card,
      offering_id: 'sonra',
      sales_start_at: '2027-05-08T11:00:00Z',
      sales_end_at: '2027-05-12T09:30:00Z',
    };
    const open = { ...later, offering_id: 'acik', sales_start_at: '2027-05-01T11:00:00Z' };
    renderWithProviders(
      <OfferingListView
        orgId={orgId}
        first={{ items: [later, open] }}
        filter={{}}
        filtered={false}
        clearHref={path}
        now={NOW}
      />,
    );
    const [first, second] = screen.getAllByRole('article');
    expect(first!.textContent).toContain('Satış açılışı: 8 Mayıs 2027 14:00');
    expect(first!.textContent).toContain('Satış bitişi: 12 Mayıs 2027 12:30');
    expect(second!.textContent).not.toContain('Satış açılışı');
    expect(second!.textContent).toContain('Satış bitişi: 12 Mayıs 2027 12:30');
  });

  it.each([
    [600, {}, 'Tahmini alıcı hizmet bedeli birim başına ₺6,00 (KDV dahil).'],
    [0, {}, 'Tahmini alıcı hizmet bedeli birim başına ₺0,00 (KDV dahil).'],
    [undefined, {}, 'Bu pakette alıcı hizmet bedeli yok.'],
    [undefined, { status: 'sold_out' }, 'Varsa alıcı hizmet bedeli sepette hesaplanır.'],
    [
      undefined,
      { approval: {} as OfferingApprovalDTO },
      'Varsa alıcı hizmet bedeli sepette hesaplanır.',
    ],
  ] as const)(
    'ayrıntıda sunucunun birim başına tahmini bedelini korur (%s, %j)',
    (fee, over, expected) => {
      const offering: OfferingDTO = {
        ...card,
        deliverables: [],
        ...(over as Partial<OfferingDTO>),
        ...(fee !== undefined ? { buyer_fee_amount: fee } : {}),
      };
      renderWithProviders(
        <>
          <OfferingSummary offering={offering} />
          <OfferingPurchase offering={offering} orgId={orgId} userId="u1" admin={false} />
        </>,
      );
      expect(screen.getByText('Satıcı henüz paket kapsamını belirtmedi.')).toBeTruthy();
      const purchase = screen.getByRole('complementary');
      expect(purchase.textContent).toContain(expected);
      expect(purchase.textContent).not.toContain('₺126,00');
      expect(screen.queryByRole('button', { name: 'Sepete ekle' })).toBeNull();
    },
  );
});
