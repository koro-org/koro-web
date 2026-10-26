// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { WithdrawContactRequest } from '@/features/contact-requests/components/withdraw-action';
import {
  getWithdrawContactRequestMockHandler,
  getWithdrawContactRequestResponseMock,
} from '@/lib/api/generated/endpoints/messaging/messaging.msw';
import { navigationMock } from '@/test/navigation-mock';
import { server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { AcknowledgeGate } from './acknowledge-gate';
import { CompanyDetailsForm } from './company-details-form';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0190a000-0000-7000-8000-00000000c001';

beforeEach(() => navigationMock.router.refresh.mockClear());

describe('AcknowledgeGate (geri alınamaz işlem)', () => {
  it('form yalnız "anladım" işaretlenince çizilir; kaldırınca gider', async () => {
    renderWithProviders(
      <AcknowledgeGate warning="Geri alınamaz." label="Anladım">
        <button type="button">Sahipliği devret</button>
      </AcknowledgeGate>,
    );
    expect(screen.getByText('Geri alınamaz.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sahipliği devret' })).toBeNull();
    const user = userEvent.setup();
    const ack = screen.getByLabelText('Anladım');
    expect(ack.getAttribute('aria-describedby')).toBeTruthy();
    await user.click(ack);
    expect(screen.getByRole('button', { name: 'Sahipliği devret' })).toBeTruthy();
    await user.click(ack);
    expect(screen.queryByRole('button', { name: 'Sahipliği devret' })).toBeNull();
  });
});

describe('CompanyDetailsForm (updateOrg şirket alanları)', () => {
  it('If-Match ile yalnız değişen alan; boş e-posta alan adı gönderilmez', async () => {
    const seen: { ifMatch: string | null; body: unknown }[] = [];
    server.use(
      http.patch('*/api/v1/orgs/:orgId', async ({ request }) => {
        seen.push({ ifMatch: request.headers.get('if-match'), body: await request.json() });
        return HttpResponse.json(
          { org_id: ORG, kind: 'company', name: 'Örnek', slug: 'ornek', status: 'active' },
          { headers: { ETag: '"o2"' } },
        );
      }),
    );
    renderWithProviders(
      <CompanyDetailsForm
        orgId={ORG}
        company={{ sector_code: 'yazilim', size_band: '11-50', hq_city: 'İstanbul' }}
        etag={'"o1"'}
      />,
    );
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText('Çalışan sayısı'), '51-200');
    await user.click(screen.getByRole('button', { name: 'Şirket bilgilerini kaydet' }));
    await vi.waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(seen).toEqual([{ ifMatch: '"o1"', body: { size_band: '51-200' } }]);
  });
});

describe('WithdrawContactRequest', () => {
  it('onay adımından sonra geri çeker; sayfa yenilenir', async () => {
    const withdrawn = vi.fn();
    server.use(
      getWithdrawContactRequestMockHandler(
        () => (withdrawn(), getWithdrawContactRequestResponseMock({ status: 'withdrawn' })),
      ),
    );
    renderWithProviders(
      <WithdrawContactRequest orgId={ORG} requestId="0190a000-0000-7000-8000-0000000000e9" />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Talebi geri çek' }));
    expect(screen.getByText(/Harcanan hak geri verilmez/)).toBeTruthy();
    expect(withdrawn).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Evet: Talebi geri çek' }));
    await vi.waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(withdrawn).toHaveBeenCalledTimes(1);
  });
});
