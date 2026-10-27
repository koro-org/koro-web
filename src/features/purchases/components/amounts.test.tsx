// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/render';

import { DroppedLineNote, LineAmountItems, OrderAmountItems } from './amounts';

const plain = (s: string | null | undefined) => (s ?? '').replace(/\s/g, ' ');

describe('tutar parçaları (WEB-025)', () => {
  it('sipariş tutarları verilen sırayla, yalnız Go’nun alanları; sıfır tutar yok, ödenecek her zaman', () => {
    const { container } = renderWithProviders(
      <dl>
        <OrderAmountItems
          amounts={{
            currency: 'TRY',
            subtotal_amount: 100000,
            vat_amount: 20000,
            vat_withheld_amount: 0,
            payable_amount: 0,
            koro_collect_amount: 0,
          }}
          keys={['subtotal', 'vat', 'vatWithheld', 'payable', 'koroCollect', 'paid']}
        />
      </dl>,
    );
    expect(plain(container.textContent)).toBe(
      'Ara toplam (KDV hariç)₺1.000,00KDV₺200,00Ödenecek₺0,00',
    );
  });

  it('kalem tutarları: KDV oranıyla; tevkifat ve ücret sıfır değilse', () => {
    const { container } = renderWithProviders(
      <dl>
        <LineAmountItems
          currency="TRY"
          line={{
            unit_price_amount: 250000,
            net_amount: 750000,
            vat_amount: 75000,
            vat_rate_bp: 1000,
            vat_withheld_amount: 0,
            buyer_fee_amount: 18000,
            payable_amount: 843000,
          }}
        />
      </dl>,
    );
    const text = plain(container.textContent);
    expect(text).toContain('Birim fiyat₺2.500,00');
    expect(text).toContain('Net₺7.500,00');
    expect(text).toContain('KDV₺750,00 (%10)');
    expect(text).toContain('Platform ücreti₺180,00');
    expect(text).toContain('Ödenecek₺8.430,00');
    expect(text).not.toContain('Tevkifat');
  });

  it('düşen kalem notu alıcıya: tutarı sipariş toplamında değil; tarih <time>', () => {
    renderWithProviders(<DroppedLineNote at="2026-10-27T09:30:00Z" view="buyer" />);
    const note = screen.getByText(/^Düştü:/);
    expect(note.textContent).toContain('sipariş toplamına dahil değil');
    expect(note.querySelector('time')?.getAttribute('dateTime')).toBe('2026-10-27T09:30:00Z');
    expect(note.querySelector('time')?.textContent).toMatch(/27 Eki 2026/);
  });
});
