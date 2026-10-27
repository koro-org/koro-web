// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/render';

import { CART_MAX_LINES } from '../cart/model';
import { cartStore } from '../cart/store';
import { AddToCart } from './add-to-cart';
import { CartLink } from './cart-link';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0190a000-0000-7000-8000-00000000c001';
const USER = '0190a000-0000-7000-8000-0000000000a1';
const OWNER = { orgId: ORG, userId: USER };
const OFFERING = '0190a000-0000-7000-8000-0000000000f1';
const id = (n: number) => `0190a000-0000-7000-8000-${String(n).padStart(12, '0')}`;

afterEach(() => cartStore.clear(OWNER));

describe('AddToCart (istek yok, sepet sekme belleğinde)', () => {
  it('ekler, adedi yerinde günceller, çıkarır; sepete bağlantı kalem sayısıyla', async () => {
    renderWithProviders(
      <AddToCart
        orgId={ORG}
        userId={USER}
        offeringId={OFFERING}
        title="Kariyer günü standı"
        perBuyerLimit={2}
      />,
    );
    const user = userEvent.setup();
    expect(screen.getByText(/1–1000 arası tam sayı\. Şirket başına en çok 2 adet\./)).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Sepete git/ })).toBeNull();

    const quantity = screen.getByLabelText('Adet');
    await user.clear(quantity);
    await user.type(quantity, '2');
    await user.click(screen.getByRole('button', { name: 'Sepete ekle' }));
    expect(cartStore.read(OWNER).lines).toEqual([
      { offeringId: OFFERING, quantity: '2', title: 'Kariyer günü standı' },
    ]);
    expect(screen.getByText('Sepete eklendi.')).toBeTruthy();
    expect(screen.getByText('Bu teklif sepette: 2 adet.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sepete git (1 kalem)' }).getAttribute('href')).toBe(
      `/sirket/${ORG}/sepet`,
    );

    // Aynı teklif ikinci satır olmaz: adet güncellenir.
    expect((screen.getByLabelText('Adet') as HTMLInputElement).value).toBe('2');
    await user.clear(screen.getByLabelText('Adet'));
    await user.type(screen.getByLabelText('Adet'), '1');
    await user.click(screen.getByRole('button', { name: 'Sepetteki adedi güncelle' }));
    expect(cartStore.read(OWNER).lines).toEqual([
      { offeringId: OFFERING, quantity: '1', title: 'Kariyer günü standı' },
    ]);
    expect(screen.getByText('Sepetteki adet güncellendi.')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Sepetten çıkar' }));
    expect(cartStore.read(OWNER).lines).toEqual([]);
    expect(screen.getByText('Sepetten çıkarıldı.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sepete ekle' })).toBeTruthy();
  });

  it('geçersiz adet sepete girmez', async () => {
    renderWithProviders(
      <AddToCart orgId={ORG} userId={USER} offeringId={OFFERING} title="Stant" />,
    );
    const user = userEvent.setup();
    const quantity = screen.getByLabelText('Adet');
    await user.clear(quantity);
    await user.type(quantity, '1001');
    await user.click(screen.getByRole('button', { name: 'Sepete ekle' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(cartStore.read(OWNER).lines).toEqual([]);
  });

  it('dolu sepete yeni teklif eklenmez', async () => {
    for (let n = 1; n <= CART_MAX_LINES; n++) {
      cartStore.put(OWNER, { offeringId: id(n), quantity: '1', title: `Teklif ${n}` });
    }
    renderWithProviders(
      <AddToCart orgId={ORG} userId={USER} offeringId={OFFERING} title="Stant" />,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Sepete ekle' }));
    expect(await screen.findByText(/Sepet dolu/)).toBeTruthy();
    expect(cartStore.read(OWNER).lines).toHaveLength(CART_MAX_LINES);
  });

  it('sepet şirkete özgü; bağlantı İngilizce', () => {
    cartStore.put(OWNER, { offeringId: id(1), quantity: '1', title: 'Teklif' });
    cartStore.put(OWNER, { offeringId: id(2), quantity: '3', title: 'Teklif 2' });
    expect(cartStore.read({ orgId: id(77), userId: USER }).lines).toEqual([]);
    renderWithProviders(<CartLink orgId={ORG} userId={USER} />, { locale: 'en' });
    expect(screen.getAllByRole('link').map((a) => a.textContent)).toEqual([
      'Go to the cart (2 items)',
    ]);
  });

  it('başka şirketin paneline geçince önceki şirketin sepeti silinir (WEB-028)', () => {
    cartStore.put(OWNER, { offeringId: id(1), quantity: '1', title: 'Teklif' });
    renderWithProviders(<CartLink orgId={id(77)} userId={USER} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(cartStore.read(OWNER).lines).toEqual([]);
  });
});
