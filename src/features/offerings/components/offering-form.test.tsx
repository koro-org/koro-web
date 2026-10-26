// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getCreateOfferingMockHandler,
  getUpdateOfferingMockHandler,
} from '@/lib/api/generated/endpoints/catalog/catalog.msw';
import type { OfferingDTO } from '@/lib/api/generated/model';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { CreateOfferingForm, EditOfferingForm, type OfferingChoices } from './offering-form';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

beforeEach(() => {
  navigationMock.router.push.mockReset();
  navigationMock.router.refresh.mockReset();
});

const ORG = '0190a000-0000-7000-8000-00000000c001';
const SERVICE = '0190a000-0000-7000-8000-00000000005a';
const PAYEE = '0190a000-0000-7000-8000-0000000000ba';
const OFFERING = '0190a000-0000-7000-8000-00000000000a';

const choices: OfferingChoices = {
  services: [{ service_id: SERVICE, name: 'Stant', default_vat_rate_bp: 2000 }],
  payees: [{ payee_id: PAYEE, title: 'Örnek Üniversitesi Vakfı', is_default: true }],
  events: [],
  universityApproval: true,
};

const draft = (over: Partial<OfferingDTO> = {}): OfferingDTO => ({
  offering_id: OFFERING,
  title: 'Stant paketi',
  status: 'draft',
  currency: 'TRY',
  unit_price_amount: 1000000,
  vat_rate_bp: 2000,
  quantity_remaining: null,
  deliverables: [{ key: 'booth', label: '3x3 stant' }],
  service: {
    service_id: SERVICE,
    name: 'Stant',
    code: 'booth',
    category: 'booth',
    fulfillment_type: 'org_bound',
  },
  seller: { org_id: ORG, name: 'Veri Kulübü', kind: 'club' },
  ...over,
});

describe('teklif formu', () => {
  it('hizmet seçeneği KDV oranını gösterir; oluşturma gövdesi kuruş + Idempotency-Key; sonra teklif sayfası', async () => {
    const created = recorder();
    const keys: (string | null)[] = [];
    server.use(
      getCreateOfferingMockHandler(async (info) => {
        await created.record(info);
        keys.push(info.request.headers.get('idempotency-key'));
        return draft();
      }),
    );
    renderWithProviders(<CreateOfferingForm orgId={ORG} kind="club" choices={choices} />);
    const user = userEvent.setup();
    expect(screen.getByRole('option', { name: 'Stant (KDV %20)' })).toBeTruthy();
    await user.selectOptions(screen.getByLabelText('Hizmet'), SERVICE);
    await user.type(screen.getByLabelText('Başlık'), 'Stant paketi');
    await user.type(screen.getByLabelText('Paket içeriği'), '3x3 stant');
    await user.type(screen.getByLabelText('Birim fiyat (TL, KDV hariç)'), '10.000');
    await user.click(screen.getByRole('button', { name: 'Taslağı oluştur' }));
    await waitFor(() =>
      expect(navigationMock.router.push).toHaveBeenCalledWith(
        `/kulup/${ORG}/teklifler/${OFFERING}`,
      ),
    );
    expect(created.bodies).toEqual([
      {
        service_id: SERVICE,
        title: 'Stant paketi',
        deliverables: [{ key: 'item_1', label: '3x3 stant' }],
        unit_price_amount: 1000000,
        invoice_trigger: 'on_fulfillment',
        requires_university_approval: false,
      },
    ]);
    expect(keys[0]).toBeTruthy();
  });

  it('belirsiz fiyat biçimi istemcide durur', async () => {
    const created = recorder();
    server.use(getCreateOfferingMockHandler(async (info) => (await created.record(info), draft())));
    renderWithProviders(<CreateOfferingForm orgId={ORG} kind="club" choices={choices} />);
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText('Hizmet'), SERVICE);
    await user.type(screen.getByLabelText('Başlık'), 'Stant paketi');
    await user.type(screen.getByLabelText('Paket içeriği'), '3x3 stant');
    await user.type(screen.getByLabelText('Birim fiyat (TL, KDV hariç)'), '1,250.50');
    await user.click(screen.getByRole('button', { name: 'Taslağı oluştur' }));
    expect((await screen.findByRole('alert')).textContent).toContain('biçimi geçersiz');
    expect(created.bodies).toEqual([]);
  });

  it('düzenleme If-Match taşır, yalnız değişeni gönderir; 412 → güncel hâlini yükle', async () => {
    const patched = recorder();
    const ifMatch: (string | null)[] = [];
    server.use(
      getUpdateOfferingMockHandler(async (info) => {
        await patched.record(info);
        ifMatch.push(info.request.headers.get('if-match'));
        return draft({ unit_price_amount: 1250000 });
      }),
    );
    renderWithProviders(<EditOfferingForm offering={draft()} etag='"v1"' choices={choices} />);
    const user = userEvent.setup();
    const price = screen.getByLabelText('Birim fiyat (TL, KDV hariç)') as HTMLInputElement;
    expect(price.value).toBe('10000');
    await user.clear(price);
    await user.type(price, '12500');
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(patched.bodies).toEqual([{ unit_price_amount: 1250000 }]);
    expect(ifMatch).toEqual(['"v1"']);

    server.use(
      problem('patch', '/api/v1/offerings/:offeringId', {
        status: 412,
        code: 'precondition_failed',
      }),
    );
    await user.clear(price);
    await user.type(price, '13000');
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(await screen.findByRole('button', { name: 'Güncel hâlini yükle' })).toBeTruthy();
  });
});
