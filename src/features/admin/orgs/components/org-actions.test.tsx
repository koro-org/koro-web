// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { OrgAdminActions } from './org-actions';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0190a000-0000-7000-8000-00000000c134';

type Seen = { idempotency: string | null; body: unknown };

function record(action: 'suspend' | 'reactivate', status: 'active' | 'suspended') {
  const seen: Seen[] = [];
  server.use(
    http.post(`*/api/v1/admin/orgs/${ORG}/${action}`, async ({ request }) => {
      seen.push({
        idempotency: request.headers.get('idempotency-key'),
        body: await request.json(),
      });
      return HttpResponse.json({
        org_id: ORG,
        kind: 'university',
        name: 'Örnek',
        slug: 'ornek',
        status,
        verified: true,
        created_at: '2026-10-01T09:00:00Z',
        updated_at: '2026-12-18T09:00:00Z',
      });
    }),
  );
  return seen;
}

function render(status: 'active' | 'suspended') {
  renderWithProviders(
    <OrgAdminActions
      org={{ org_id: ORG, kind: 'university', status, name: 'Örnek' }}
      roles={['platform_admin']}
      reauth="totp"
    />,
  );
  return userEvent.setup();
}

const hintOf = (field: HTMLElement) =>
  (field.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ');

describe('kuruluşu askıya alma ve yeniden etkinleştirme (BE-252, WEB-134)', () => {
  it('iki metin ayrı alanda: gidecek gerekçe ile iç not kendi yardımıyla, gövdede kendi adıyla', async () => {
    const seen = record('suspend', 'suspended');
    const user = render('active');
    const suspend = () => screen.getByRole('button', { name: 'Askıya al' });
    expect(suspend().classList.contains('bg-destructive')).toBe(true);
    await user.click(suspend());
    expect(suspend().classList.contains('bg-destructive')).toBe(true);
    const orgReason = screen.getByLabelText('Kuruluşa gidecek gerekçe');
    const note = screen.getByLabelText('İç not');
    expect(hintOf(orgReason)).toMatch(/e-postayla gider ve panellerinde görünür; kişisel veri/);
    expect(hintOf(orgReason)).toMatch(/3–500 karakter/);
    expect(hintOf(note)).toMatch(/Yalnız denetim kaydına girer; kuruluş görmez/);

    await user.type(orgReason, '  Tüzük belgesi eksik. ');
    await user.type(note, 'Destek kaydı 42');
    await user.type(screen.getByRole('textbox', { name: /Doğrulama kodu/ }), '123456');
    await user.click(screen.getByRole('button', { name: 'Askıya al' }));
    await screen.findByText('Organizasyon askıya alındı; yöneticilerine gerekçeyle bildirildi.');
    expect(seen).toHaveLength(1);
    expect(seen[0]!.idempotency).toBeTruthy();
    expect(seen[0]!.body).toEqual({
      org_reason: 'Tüzük belgesi eksik.',
      reason: 'Destek kaydı 42',
      reauth: { totp_code: '123456' },
    });
  });

  it.each(['', '   '])(
    'gidecek gerekçe zorunlu (%j): istek gitmez, hata kendi alanında',
    async (text) => {
      const seen = record('suspend', 'suspended');
      const user = render('active');
      await user.click(screen.getByRole('button', { name: 'Askıya al' }));
      const orgReason = screen.getByLabelText('Kuruluşa gidecek gerekçe');
      if (text) await user.type(orgReason, text);
      await user.type(screen.getByLabelText('İç not'), 'Destek kaydı 42');
      await user.type(screen.getByRole('textbox', { name: /Doğrulama kodu/ }), '123456');
      await user.click(screen.getByRole('button', { name: 'Askıya al' }));
      await vi.waitFor(() => expect(orgReason.getAttribute('aria-invalid')).toBe('true'));
      expect(screen.getByLabelText('İç not').getAttribute('aria-invalid')).not.toBe('true');
      expect(seen).toEqual([]);
    },
  );

  it('yeniden etkinleştirme: yalnız iç not; kuruluşa gitmediği yazar', async () => {
    const seen = record('reactivate', 'active');
    const user = render('suspended');
    const reopen = screen.getByRole('button', { name: 'Yeniden etkinleştir' });
    expect(reopen.classList.contains('bg-destructive')).toBe(false);
    await user.click(reopen);
    expect(screen.queryByLabelText('Kuruluşa gidecek gerekçe')).toBeNull();
    const note = screen.getByLabelText('İç not');
    expect(hintOf(note)).toMatch(/askının kalktığı bildirilir, bu not gönderilmez/);
    await user.type(note, 'Belge geldi');
    await user.type(screen.getByRole('textbox', { name: /Doğrulama kodu/ }), '123456');
    await user.click(screen.getByRole('button', { name: 'Yeniden etkinleştir' }));
    await screen.findByText('Organizasyon yeniden etkinleştirildi; yöneticilerine bildirildi.');
    expect(seen[0]!.body).toEqual({ reason: 'Belge geldi', reauth: { totp_code: '123456' } });
  });
});
