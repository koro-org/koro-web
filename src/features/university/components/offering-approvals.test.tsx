// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getDecideUniversityOfferingApprovalMockHandler } from '@/lib/api/generated/endpoints/catalog/catalog.msw';
import type { OfferingDTO } from '@/lib/api/generated/model';
import { navigationMock } from '@/test/navigation-mock';
import { problem, recorder, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { OfferingApprovalList } from './offering-approvals';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const UNI = '0190a000-0000-7000-8000-00000000a001';
const offering = (over: Partial<OfferingDTO> = {}): OfferingDTO => ({
  offering_id: '0190a000-0000-7000-8000-0000000000f1',
  title: 'Kariyer günü stant',
  service: {
    service_id: '0190a000-0000-7000-8000-0000000000s1',
    code: 'booth',
    name: 'Stant',
    category: 'event',
    fulfillment_type: 'event_bound',
  },
  seller: { org_id: '0190a000-0000-7000-8000-0000000000c1', name: 'Bilişim Kulübü', kind: 'club' },
  unit_price_amount: 150000,
  vat_rate_bp: 2000,
  currency: 'TRY',
  quantity_remaining: 3,
  status: 'pending_approval',
  deliverables: [{ key: 'logo', label: 'Afişte logo' }],
  approval: {
    created_by: '0190a000-0000-7000-8000-0000000000b9',
    quantity_total: 3,
    quantity_sold: 0,
    invoice_trigger: 'on_payment',
    blocked_sponsor_flags: [],
    requires_university_approval: true,
    university_approval_status: 'pending',
    created_at: '2026-10-20T10:00:00Z',
    updated_at: '2026-10-21T10:00:00Z',
    submitted_at: '2026-10-21T10:00:00Z',
  },
  ...over,
});

beforeEach(() => navigationMock.router.refresh.mockClear());

describe('OfferingApprovalList', () => {
  it('teklifi gösterir; onay kararı not ve Idempotency-Key ile gider, sonuç duyurulur', async () => {
    const bodies = recorder();
    const keys: (string | null)[] = [];
    server.use(
      getDecideUniversityOfferingApprovalMockHandler(async (info) => {
        await bodies.record(info);
        keys.push(info.request.headers.get('Idempotency-Key'));
        expect(info.params.orgId).toBe(UNI);
        return offering({
          status: 'pending_approval',
          approval: { ...offering().approval!, university_approval_status: 'approved' },
        });
      }),
    );
    renderWithProviders(<OfferingApprovalList orgId={UNI} first={{ items: [offering()] }} />);
    const card = screen.getByRole('article', { name: 'Kariyer günü stant' });
    expect(within(card).getByText('Bilişim Kulübü')).toBeTruthy();
    expect(within(card).getByText(/1\.500,00.*%20 KDV/)).toBeTruthy();
    expect(within(card).getByText('Koro ekibi inceliyor')).toBeTruthy();
    expect(within(card).getByText('Afişte logo')).toBeTruthy();

    const user = userEvent.setup();
    await user.click(within(card).getByRole('radio', { name: 'Onayla' }));
    await user.type(within(card).getByLabelText('Kulübe not'), 'Uygun');
    await user.click(within(card).getByRole('button', { name: 'Kararı kaydet' }));
    await vi.waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(bodies.bodies).toEqual([{ decision: 'approved', note: 'Uygun' }]);
    expect(keys[0]).toBeTruthy();
    expect(
      screen.getByText('“Kariyer günü stant” onaylandı. Koro ekibi de onaylayınca satışa çıkar.'),
    ).toBeTruthy();
  });

  it('karar seçilmeden gönderilmez; boş not gövdeye girmez', async () => {
    const bodies = recorder();
    server.use(
      getDecideUniversityOfferingApprovalMockHandler(async (info) => {
        await bodies.record(info);
        return offering({ status: 'draft' });
      }),
    );
    renderWithProviders(<OfferingApprovalList orgId={UNI} first={{ items: [offering()] }} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Kararı kaydet' }));
    expect(bodies.bodies).toEqual([]);
    await user.click(screen.getByRole('radio', { name: 'Reddet' }));
    await user.click(screen.getByRole('button', { name: 'Kararı kaydet' }));
    await vi.waitFor(() => expect(bodies.bodies).toEqual([{ decision: 'rejected' }]));
  });

  it('Go hatası çevrilir (teklif artık uygun değil)', async () => {
    server.use(
      problem('post', '/api/v1/orgs/:orgId/offering-approvals/:offeringId/decision', {
        status: 409,
        code: 'catalog.invalid_state',
      }),
    );
    renderWithProviders(<OfferingApprovalList orgId={UNI} first={{ items: [offering()] }} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('radio', { name: 'Onayla' }));
    await user.click(screen.getByRole('button', { name: 'Kararı kaydet' }));
    expect(
      await screen.findAllByText(
        'Paketin durumu değişmiş olabilir, bu işlem şu an yapılamıyor. Sayfayı yenile.',
      ),
    ).not.toHaveLength(0);
    expect(navigationMock.router.refresh).not.toHaveBeenCalled();
  });

  it('boş kuyruk; devamı istemcide ham istekle', async () => {
    const urls: string[] = [];
    server.use(
      http.get('*/api/v1/orgs/:orgId/offering-approvals', ({ request }) => {
        urls.push(request.url);
        return HttpResponse.json({
          items: [
            offering({ offering_id: '0190a000-0000-7000-8000-0000000000f2', title: 'İkinci' }),
          ],
        });
      }),
    );
    renderWithProviders(
      <OfferingApprovalList orgId={UNI} first={{ items: [offering()], next_cursor: 'c2' }} />,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Daha fazla göster' }));
    expect(await screen.findByRole('article', { name: 'İkinci' })).toBeTruthy();
    expect(new URL(urls[0]!).searchParams.get('cursor')).toBe('c2');
  });

  it('boş liste', () => {
    renderWithProviders(<OfferingApprovalList orgId={UNI} first={{ items: [] }} />);
    expect(screen.getByText('Onay bekleyen paket yok.')).toBeTruthy();
  });
});
