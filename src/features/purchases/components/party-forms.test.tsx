// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getCreateBuyerLegalPartyMockHandler,
  getCreateBuyerLegalPartyResponseMock,
} from '@/lib/api/generated/endpoints/parties/parties.msw';
import type { LegalPartyDTO } from '@/lib/api/generated/model';
import { navigationMock } from '@/test/navigation-mock';
import { server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { CreatePartyForm, EditPartyForm } from './party-forms';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0190a000-0000-7000-8000-00000000c001';
const PARTY = '0190a000-0000-7000-8000-0000000000a1';

const party: LegalPartyDTO = {
  party_id: PARTY,
  kind: 'buyer_company',
  legal_type: 'company',
  title: 'Örnek Yazılım A.Ş.',
  tax_office: 'Kadıköy',
  tax_no: '******7890',
  mersis_no: '************0001',
  tax_ids_masked: true,
  email: 'fatura@ornek.com.tr',
  address: { line1: 'Moda Cd. 1', city: 'İstanbul', district: 'Kadıköy' },
  vat_status: 'vat_payer',
  status: 'verified',
  created_at: '2026-10-01T10:00:00Z',
  updated_at: '2026-10-01T10:00:00Z',
  documents: [],
};

beforeEach(() => {
  navigationMock.router.push.mockClear();
  navigationMock.router.refresh.mockClear();
});

describe('fatura bilgisi formları', () => {
  it('oluşturma: boş isteğe bağlı alanlar gönderilmez; başarıda ayrıntıya gidilir', async () => {
    const bodies: unknown[] = [];
    server.use(
      getCreateBuyerLegalPartyMockHandler(async ({ request }) => {
        bodies.push(await request.clone().json());
        return getCreateBuyerLegalPartyResponseMock({ party_id: PARTY });
      }),
    );
    renderWithProviders(<CreatePartyForm orgId={ORG} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Unvan'), 'Örnek Yazılım A.Ş.');
    await user.type(screen.getByLabelText('Vergi dairesi'), 'Kadıköy');
    await user.type(screen.getByLabelText('Vergi kimlik numarası (VKN)'), '1234567890');
    await user.type(screen.getByLabelText('Fatura e-postası'), 'fatura@ornek.com.tr');
    await user.type(screen.getByLabelText('Açık adres'), 'Moda Cd. 1');
    await user.type(screen.getByLabelText('İl'), 'İstanbul');
    await user.click(screen.getByRole('button', { name: 'Fatura bilgisini kaydet' }));
    await vi.waitFor(() =>
      expect(navigationMock.router.push).toHaveBeenCalledWith(`/sirket/${ORG}/yasal/${PARTY}`),
    );
    expect(bodies).toEqual([
      {
        legal_type: 'company',
        title: 'Örnek Yazılım A.Ş.',
        tax_office: 'Kadıköy',
        tax_no: '1234567890',
        email: 'fatura@ornek.com.tr',
        address: { line1: 'Moda Cd. 1', city: 'İstanbul' },
      },
    ]);
  });

  it('düzenleme: maskeli VKN/MERSİS forma girmez ve geri gönderilmez; yalnız değişen alan, If-Match ile', async () => {
    const seen: { ifMatch: string | null; body: unknown }[] = [];
    server.use(
      http.patch('*/api/v1/orgs/:orgId/legal-parties/:partyId', async ({ request }) => {
        seen.push({ ifMatch: request.headers.get('if-match'), body: await request.json() });
        return HttpResponse.json(
          { ...party, status: 'pending_verification' },
          { headers: { ETag: '"v2"' } },
        );
      }),
    );
    renderWithProviders(<EditPartyForm orgId={ORG} party={party} etag={'"v1"'} />);
    expect((screen.getByLabelText('Vergi kimlik numarası (VKN)') as HTMLInputElement).value).toBe(
      '',
    );
    expect(screen.getByText(/Kayıtlı: \*\*\*\*\*\*7890/)).toBeTruthy();
    expect(screen.getByText(/doğrulamayı yeniden başlatır/)).toBeTruthy();
    const user = userEvent.setup();
    const phone = screen.getByLabelText('Telefon');
    await user.type(phone, '+905551112233');
    await user.click(screen.getByRole('button', { name: 'Değişiklikleri kaydet' }));
    await vi.waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(seen).toEqual([{ ifMatch: '"v1"', body: { phone: '+905551112233' } }]);
  });

  it('düzenleme: adres değişince adresin tamamı gider (sözleşme satır + şehir ister)', async () => {
    const seen: unknown[] = [];
    server.use(
      http.patch('*/api/v1/orgs/:orgId/legal-parties/:partyId', async ({ request }) => {
        seen.push(await request.json());
        return HttpResponse.json(party, { headers: { ETag: '"v2"' } });
      }),
    );
    renderWithProviders(<EditPartyForm orgId={ORG} party={party} etag={'"v1"'} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Posta kodu'), '34710');
    await user.click(screen.getByRole('button', { name: 'Değişiklikleri kaydet' }));
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]).toEqual({
      address: { line1: 'Moda Cd. 1', district: 'Kadıköy', city: 'İstanbul', postal_code: '34710' },
    });
  });
});
