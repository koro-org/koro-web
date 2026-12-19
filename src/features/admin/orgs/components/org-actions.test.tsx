// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { ADMIN_PATHS } from '@/lib/routes';
import { problem, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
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
      party={false}
    />,
  );
  return userEvent.setup();
}

const hintOf = (field: HTMLElement) =>
  (field.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ');

const VERIFY = `/api/v1/admin/orgs/${ORG}/verify`;
const CLOSE = `/api/v1/orgs/${ORG}/close`;
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });

function application(role = 'platform_admin', party = false) {
  navigationMock.router.replace.mockClear();
  navigationMock.router.refresh.mockClear();
  renderWithProviders(
    <OrgAdminActions
      org={{ org_id: ORG, kind: 'company', status: 'pending_review', name: 'Örnek' }}
      roles={[role]}
      reauth="totp"
      party={party}
    />,
  );
  return userEvent.setup();
}

describe('kuruluş başvurusu', () => {
  it('iki sonuç karar bölümünde düğmelere bağlı, akış moderasyonu kendi bölümünde', async () => {
    const user = application();
    const decision = within(screen.getByRole('region', { name: 'Başvuru kararı' }));
    const approve = decision.getByRole('button', { name: 'Başvuruyu onayla' });
    const reject = decision.getByRole('button', { name: 'Reddet ve kapat' });
    expect(hintOf(approve)).toMatch(/doğrulanır ve etkinleşir.*Yöneticilerine bildirim/);
    expect(hintOf(reject)).toMatch(
      /kalıcı olarak kapanır.*üyelikler sona erer.*Kurucuya ret gerekçesi/,
    );
    expect(decision.queryByText('Akış moderasyonu')).toBeNull();
    const summary = screen.getByText('Akış moderasyonu');
    expect(summary.closest('details')?.open).toBe(false);
    await user.click(summary);
    expect(button('Moderasyon kararını kaydet')).toBeTruthy();
    expect(decision.queryByRole('radio')).toBeNull();
  });

  it('başvuru onayı ayrıca teyit edilir, vazgeçince odak döner, başarıda ikinci karar verilemez', async () => {
    const seen: unknown[] = [];
    server.use(
      http.post(`*${VERIFY}`, async ({ request }) => {
        seen.push(await request.json());
        return HttpResponse.json({ org_id: ORG, status: 'active', verified: true });
      }),
    );
    const user = application();
    const approve = button('Başvuruyu onayla');
    await user.click(approve);
    expect(document.activeElement?.textContent).toContain('Örnek doğrulansın');
    expect(button('Reddet ve kapat').disabled).toBe(true);
    await user.click(button('Karar vermeden geri dön'));
    expect(document.activeElement).toBe(approve);
    expect(seen).toEqual([]);
    await user.keyboard('{Enter}');
    await user.click(button('Evet: Başvuruyu onayla'));
    await screen.findByText('Başvuru onaylandı ve kuruluş etkinleşti.');
    expect(seen).toEqual([{}]);
    expect(navigationMock.router.refresh).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Reddet ve kapat' })).toBeNull();
  });

  it('ret gerekçe, açık onay ve doğrulama ister, vazgeçme kanıtı temizler', async () => {
    const seen: Seen[] = [];
    server.use(
      http.post(`*${CLOSE}`, async ({ request }) => {
        seen.push({
          body: await request.json(),
          idempotency: request.headers.get('idempotency-key'),
        });
        return HttpResponse.json({ org_id: ORG, status: 'closed' });
      }),
    );
    const user = application();
    const reject = button('Reddet ve kapat');
    await user.click(reject);
    expect(button('Başvuruyu onayla').disabled).toBe(true);
    const ack = () => screen.getByRole('checkbox', { name: 'Anladım, kapatmak istiyorum' });
    expect(hintOf(ack())).toMatch(
      /geri alınamaz.*yayından kalkar.*Açık sipariş veya ödeme.*yeniden doğrulaman/,
    );
    expect(screen.queryByLabelText('Kapatma gerekçesi')).toBeNull();
    await user.click(ack());
    const reason = () => screen.getByLabelText<HTMLTextAreaElement>('Kapatma gerekçesi');
    const code = () => screen.getByRole<HTMLInputElement>('textbox', { name: /Doğrulama kodu/ });
    expect(hintOf(reason())).toContain('Kurucu bu gerekçeyi e-postayla alır');
    await user.type(reason(), 'Eksik bilgi');
    await user.type(code(), '123456');
    await user.click(button('Karar vermeden geri dön'));
    expect(document.activeElement).toBe(reject);
    await user.click(reject);
    expect(screen.queryByLabelText('Kapatma gerekçesi')).toBeNull();
    await user.click(ack());
    expect(reason().value).toBe('');
    expect(code().value).toBe('');
    await user.click(button('Organizasyonu kapat'));
    await screen.findByRole('alert');
    expect(seen).toEqual([]);
    await user.type(reason(), 'Eksik belge');
    await user.type(code(), '654321');
    await user.click(button('Organizasyonu kapat'));
    await vi.waitFor(() =>
      expect(navigationMock.router.replace).toHaveBeenCalledWith(ADMIN_PATHS.orgs),
    );
    expect(seen).toHaveLength(1);
    expect(seen[0]!.idempotency).toBeTruthy();
    expect(seen[0]!.body).toEqual({ reason: 'Eksik belge', reauth: { totp_code: '654321' } });
  });

  it.each([
    [409, 'orgs.open_commerce', 'Açık sipariş ya da ödeme varken organizasyon kapatılamaz.'],
    [403, 'forbidden', 'Bu işlem için yetkiniz yok.'],
  ] as const)('Go %i döndüğünde kapanış gerçekleşmez', async (status, code, message) => {
    server.use(problem('post', CLOSE, { status, code }));
    const user = application();
    await user.click(button('Reddet ve kapat'));
    await user.click(screen.getByRole('checkbox', { name: 'Anladım, kapatmak istiyorum' }));
    await user.type(screen.getByLabelText('Kapatma gerekçesi'), 'Belge eksik');
    await user.type(screen.getByLabelText(/Doğrulama kodu/), '123456');
    await user.click(button('Organizasyonu kapat'));
    expect((await screen.findByRole('alert')).textContent).toContain(message);
    expect(navigationMock.router.replace).not.toHaveBeenCalled();
  });

  it.each(['moderator', 'support'])('%s başvuru kararı veremez', (role) => {
    application(role);
    expect(screen.queryByRole('region', { name: 'Başvuru kararı' })).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(!!screen.queryByText('Akış moderasyonu')).toBe(role === 'moderator');
  });

  it('kuruluş üyesi kendi başvurusunu onaylayamaz veya reddedemez', () => {
    application('platform_admin', true);
    expect(screen.getByRole('note').textContent).toContain('başka bir platform yöneticisi');
    expect(screen.queryByRole('region', { name: 'Başvuru kararı' })).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it.each(['active', 'suspended', 'closed'] as const)(
    '%s durumunda başvuru reddi yok',
    (status) => {
      renderWithProviders(
        <OrgAdminActions
          org={{ org_id: ORG, kind: 'company', status, name: 'Örnek' }}
          roles={['platform_admin']}
          reauth="password"
          party={false}
        />,
      );
      expect(screen.queryByRole('region', { name: 'Başvuru kararı' })).toBeNull();
      expect(!!screen.queryByRole('checkbox', { name: 'Anladım, kapatmak istiyorum' })).toBe(
        status !== 'closed',
      );
      expect(button('Moderasyon kararını kaydet')).toBeTruthy();
    },
  );
});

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
