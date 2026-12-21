// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/render';

import { CART_MAX_LINES } from '../cart/model';
import { cartStore } from '../cart/store';
import { AddToCart } from './add-to-cart';
import { OrgCartButton } from '@/features/org/components/org-cart-button';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0190a000-0000-7000-8000-00000000c001';
const USER = '0190a000-0000-7000-8000-0000000000a1';
const OWNER = { orgId: ORG, userId: USER };
const OFFERING = '0190a000-0000-7000-8000-0000000000f1';
const id = (n: number) => `0190a000-0000-7000-8000-${String(n).padStart(12, '0')}`;

afterEach(() => cartStore.clear(OWNER));

describe('AddToCart (istek yok, sepet sekme belleğinde)', () => {
  it('ekler; sepetteyken "Sepete eklendi" ve sepete bağlantı', async () => {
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
    expect(screen.getByText('En çok 2 adet alabilirsin.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Sepete git' })).toBeNull();

    const quantity = screen.getByLabelText('Adet');
    await user.clear(quantity);
    await user.type(quantity, '2');
    await user.click(screen.getByRole('button', { name: 'Sepete ekle' }));
    expect(cartStore.read(OWNER).lines).toEqual([
      { offeringId: OFFERING, quantity: '2', title: 'Kariyer günü standı' },
    ]);
    expect(screen.getByRole('status').textContent).toBe('Sepete eklendi');
    expect(screen.getByRole('link', { name: 'Sepete git' }).getAttribute('href')).toBe(
      `/sirket/${ORG}/sepet`,
    );
    expect(screen.queryByLabelText('Adet')).toBeNull();
  });

  it('satış kapalıysa düğme kapalı, neden yanında', () => {
    renderWithProviders(
      <AddToCart
        orgId={ORG}
        userId={USER}
        offeringId={OFFERING}
        title="Stant"
        closedReason="Bu paket tükendi."
      />,
    );
    const button = screen.getByRole('button', { name: 'Sepete ekle' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-describedby')).toBe('sepete-ekle-neden');
    expect(screen.getByText('Bu paket tükendi.').id).toBe('sepete-ekle-neden');
    expect(screen.queryByLabelText('Adet')).toBeNull();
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
    expect(await screen.findByText(/Sepetin dolu/)).toBeTruthy();
    expect(cartStore.read(OWNER).lines).toHaveLength(CART_MAX_LINES);
  });

  it('sepet şirkete özgü; çekmece satırları ve "Siparişi tamamla"', async () => {
    cartStore.put(OWNER, { offeringId: id(1), quantity: '1', title: 'Teklif' });
    cartStore.put(OWNER, { offeringId: id(2), quantity: '3', title: 'Teklif 2' });
    expect(cartStore.read({ orgId: id(77), userId: USER }).lines).toEqual([]);
    renderWithProviders(<OrgCartButton orgId={ORG} userId={USER} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Sepet, 2 kalem' }));
    const dialog = await screen.findByRole('dialog', { name: 'Sepet' });
    expect(dialog.textContent).toContain('Teklif 2');
    expect(dialog.textContent).toContain('Adet 3');
    expect(screen.getByRole('link', { name: 'Siparişi tamamla' }).getAttribute('href')).toBe(
      `/sirket/${ORG}/sepet`,
    );
  });

  it('başka şirketin paneline geçince önceki şirketin sepeti silinir (WEB-028)', () => {
    cartStore.put(OWNER, { offeringId: id(1), quantity: '1', title: 'Teklif' });
    renderWithProviders(<OrgCartButton orgId={id(77)} userId={USER} />);
    expect(screen.getByRole('button', { name: 'Sepet' })).toBeTruthy();
    expect(cartStore.read(OWNER).lines).toEqual([]);
  });
});
