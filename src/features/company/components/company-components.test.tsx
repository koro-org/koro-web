// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { WithdrawContactRequest } from '@/features/contact-requests/components/withdraw-action';
import { OrgProfileEditor } from '@/features/org/components/org-profile-editor';
import {
  getWithdrawContactRequestMockHandler,
  getWithdrawContactRequestResponseMock,
} from '@/lib/api/generated/endpoints/messaging/messaging.msw';
import { navigationMock } from '@/test/navigation-mock';
import { server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { AcknowledgeGate } from './acknowledge-gate';
import { CompanyDetailsForm, type CompanyDetailsView } from './company-details-form';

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
  const company = { sector_code: 'yazilim', size_band: '11-50', hq_city: 'İstanbul' };
  const renderEditor = (details: CompanyDetailsView = company) =>
    renderWithProviders(
      <OrgProfileEditor orgId={ORG} org={{ name: 'Örnek' }} etag={'"o1"'}>
        <CompanyDetailsForm orgId={ORG} company={details} />
      </OrgProfileEditor>,
    );

  function patchHandler(seen: { ifMatch: string | null; body: unknown }[]) {
    return http.patch('*/api/v1/orgs/:orgId', async ({ request }) => {
      seen.push({ ifMatch: request.headers.get('if-match'), body: await request.json() });
      return HttpResponse.json(
        { org_id: ORG, kind: 'company', name: 'Örnek', slug: 'ornek', status: 'active' },
        { headers: { ETag: `"o${seen.length + 1}"` } },
      );
    });
  }

  it('If-Match ile yalnız değişen alan; boş e-posta alan adı gönderilmez', async () => {
    const seen: { ifMatch: string | null; body: unknown }[] = [];
    server.use(patchHandler(seen));
    renderEditor();
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText('Çalışan sayısı'), '51-200');
    await user.click(screen.getByRole('button', { name: 'Şirket bilgilerini kaydet' }));
    await vi.waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(seen).toEqual([{ ifMatch: '"o1"', body: { size_band: '51-200' } }]);
  });

  it('e-posta alan adı ön dolu, doğrulama durumu görünür; merkez şehri boşaltılınca temizlenir (BE-127)', async () => {
    const seen: { ifMatch: string | null; body: unknown }[] = [];
    server.use(patchHandler(seen));
    renderEditor({
      ...company,
      email_domain: 'ornek.com.tr',
      domain_verified_at: '2026-10-20T09:00:00Z',
    });
    expect((screen.getByLabelText('E-posta alan adı') as HTMLInputElement).value).toBe(
      'ornek.com.tr',
    );
    expect(screen.getByText(/Alan adı doğrulandı/)).toBeTruthy();
    const user = userEvent.setup();
    await user.clear(screen.getByLabelText('Merkez şehri'));
    await user.click(screen.getByRole('button', { name: 'Şirket bilgilerini kaydet' }));
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]!.body).toEqual({ hq_city: '' });
  });

  it('doğrulanmamış alan adı', () => {
    renderEditor({ ...company, email_domain: 'ornek.com.tr' });
    expect(screen.getByText(/henüz doğrulanmadı/)).toBeTruthy();
  });

  it('profil formuyla tek ETag: profil kaydından sonra şirket formu yeni sürümle gider (412 yok)', async () => {
    const seen: { ifMatch: string | null; body: unknown }[] = [];
    server.use(patchHandler(seen));
    renderEditor();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Şehir'), 'Ankara');
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    await user.selectOptions(screen.getByLabelText('Çalışan sayısı'), '51-200');
    await user.click(screen.getByRole('button', { name: 'Şirket bilgilerini kaydet' }));
    await vi.waitFor(() => expect(seen).toHaveLength(2));
    expect(seen).toEqual([
      { ifMatch: '"o1"', body: { city: 'Ankara' } },
      { ifMatch: '"o2"', body: { size_band: '51-200' } },
    ]);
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
