// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { isOrgMember } from '../tax-id-review';
import { TaxIdReviewDecision } from './tax-id-review';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0190a000-0000-7000-8000-00000000c091';
const APPROVE = `/api/v1/admin/orgs/${ORG}/tax-id-change/approve`;
const REJECT = `/api/v1/admin/orgs/${ORG}/tax-id-change/reject`;
const REQUESTED = '2026-11-10T09:30:00Z';

type Seen = { ifMatch: string | null; idempotency: string | null; body: unknown };

/** Go'nun başarılı yanıtı: `OrgDTO` + yeni ETag (ret durumu değiştirir; onayda aynı kalır). */
function decided(path: string, seen: Seen[], status: 'active' | 'suspended') {
  return http.post(`*${path}`, async ({ request }) => {
    seen.push({
      ifMatch: request.headers.get('if-match'),
      idempotency: request.headers.get('idempotency-key'),
      body: await request.json(),
    });
    return HttpResponse.json(
      {
        org_id: ORG,
        kind: 'company',
        name: 'Örnek',
        slug: 'ornek',
        status,
        verified: true,
        created_at: '2026-10-01T09:00:00Z',
        updated_at: '2026-11-11T09:00:00Z',
      },
      { headers: { ETag: status === 'active' ? '"t1"' : '"t2"' } },
    );
  });
}

function render(party = false) {
  const onDone = vi.fn();
  renderWithProviders(
    <TaxIdReviewDecision
      orgId={ORG}
      requestedAt={REQUESTED}
      party={party}
      etag={'"t1"'}
      reauth="totp"
      onDone={onDone}
    />,
  );
  return { onDone, user: userEvent.setup() };
}

describe('vergi kimliği incelemesinin kararı (BE-206, BE-208; WEB-091)', () => {
  it('taraf ipucu: oturumdaki kişi şirketin üyesiyse', () => {
    expect(isOrgMember([{ org_id: 'a' }, { org_id: ORG }], ORG)).toBe(true);
    expect(isOrgMember([{ org_id: 'a' }], ORG)).toBe(false);
    expect(isOrgMember(undefined, ORG)).toBe(false);
  });

  it('taraf: karar düğmesi yok, başka platform yöneticisi karar vermeli denir', () => {
    render(true);
    expect(screen.getByText(/Bu şirketin üyesisin; vergi kimliği incelemesine/)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('onay: not isteğe bağlı, If-Match okunan ETag, Idempotency-Key; boş not gövdeye girmez', async () => {
    const seen: Seen[] = [];
    server.use(decided(APPROVE, seen, 'active'));
    const { onDone, user } = render();
    expect(screen.getByText(/değiştirdi \(10 Kas 2026/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Yeni kimliği onayla' }));
    expect(screen.getByText(/durumu ve doğrulaması değişmez/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Onayla' }));
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledWith('taxIdApproved'));
    expect(seen).toHaveLength(1);
    expect(seen[0]!.ifMatch).toBe('"t1"');
    expect(seen[0]!.idempotency).toBeTruthy();
    expect(seen[0]!.body).toEqual({});
  });

  it('ret: uyarı ve alan yardımı gerekçenin şirkete gösterildiğini söyler; gerekçe + TOTP + If-Match gider', async () => {
    const seen: Seen[] = [];
    server.use(decided(REJECT, seen, 'suspended'));
    const { onDone, user } = render();
    await user.click(screen.getByRole('button', { name: 'Reddet ve askıya al' }));
    expect(screen.getByText(/Ret şirketi askıya alır\. Gerekçe şirkete gösterilir/)).toBeTruthy();
    expect(screen.getByText(/3–500 karakter\. Şirkete gösterilir; kişisel veri/)).toBeTruthy();
    await user.type(screen.getByLabelText('Ret gerekçesi'), 'Vergi levhası eşleşmiyor.');
    await user.type(screen.getByRole('textbox', { name: /Doğrulama kodu/ }), '123456');
    await user.click(screen.getByRole('button', { name: 'Reddet ve askıya al' }));
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledWith('taxIdRejected'));
    expect(seen[0]!.ifMatch).toBe('"t1"');
    expect(seen[0]!.body).toEqual({
      reason: 'Vergi levhası eşleşmiyor.',
      reauth: { totp_code: '123456' },
    });
  });

  it('Go 403 forbidden = taraf; 409 = bekleyen inceleme yok; 412 = kimlik sen bakarken değişti', async () => {
    const { onDone, user } = render();
    await user.click(screen.getByRole('button', { name: 'Yeni kimliği onayla' }));
    const approve = screen.getByRole('button', { name: 'Onayla' });

    server.use(problem('post', APPROVE, { code: 'forbidden', status: 403 }));
    await user.click(approve);
    expect(
      (await screen.findAllByText(/Bu şirketin üyesisin; vergi kimliği incelemesine/)).length,
    ).toBeGreaterThan(0);

    server.use(problem('post', APPROVE, { code: 'orgs.invalid_state', status: 409 }));
    await user.click(approve);
    expect((await screen.findAllByText(/Bekleyen inceleme yok/)).length).toBeGreaterThan(0);

    server.use(problem('post', APPROVE, { code: 'precondition_failed', status: 412 }));
    await user.click(approve);
    expect(
      (await screen.findAllByText(/Vergi kimliği sen bakarken değişti/)).length,
    ).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Güncel hâlini yükle' })).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
  });
});
