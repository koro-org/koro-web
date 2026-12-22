// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getAdminQueryAuditEventsMockHandler } from '@/lib/api/generated/endpoints/audit/audit.msw';
import { getAdminQueryEmailSuppressionsMockHandler } from '@/lib/api/generated/endpoints/notify/notify.msw';
import { navigationMock } from '@/test/navigation-mock';
import { server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { AuditSearch } from './audit-search';
import { EmailSuppressions } from './email-suppressions';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ACTOR = '0190a000-0000-7000-8000-0000000000a9';

beforeEach(() => {
  navigationMock.router.push.mockClear();
  navigationMock.router.replace.mockClear();
});

describe('AuditSearch', () => {
  it('arama yalnız düğmeyle, POST gövdesinde; boş süzgeç gönderilmez, ölçütler adrese yazılmaz', async () => {
    const urls: URL[] = [];
    const bodies: unknown[] = [];
    server.use(
      getAdminQueryAuditEventsMockHandler(async ({ request }) => {
        urls.push(new URL(request.url));
        bodies.push(await request.json());
        return {
          items: [
            {
              event_id: '0190a000-0000-7000-8000-0000000000e1',
              action: 'students.profile.read_admin',
              outcome: 'success',
              occurred_at: '2026-10-25T09:00:00Z',
              actor: { user_id: ACTOR, display: 'Destek Kişisi' },
              resource_type: 'student_profile',
              reason: 'Sifre sifirlama sikayeti',
              ip: '203.0.113.7',
              metadata: { break_glass: true, ticket_ref: 'DST-42' },
            },
          ],
        };
      }),
    );
    renderWithProviders(<AuditSearch from="2026-09-27" to="2026-10-26" today="2026-10-26" />);
    expect(urls).toHaveLength(0);
    const u = userEvent.setup();
    await u.selectOptions(screen.getByLabelText('Gerekçeli erişim'), 'true');
    await u.type(screen.getByLabelText('Yapan kişinin kimliği'), ACTOR);
    await u.type(screen.getByLabelText('Kayıt türü'), 'student_profile');
    await u.click(screen.getByRole('button', { name: 'Ara' }));
    const result = await screen.findByRole('region', { name: 'Kayıtlar' });
    expect(within(result).getByText('Öğrenci profiline gerekçeli erişim')).toBeTruthy();
    expect(within(result).getByText('students.profile.read_admin')).toBeTruthy();
    expect(within(result).getByText('Öğrenci profili')).toBeTruthy();
    expect(within(result).getByText('student_profile')).toBeTruthy();
    expect(within(result).getByText('Sifre sifirlama sikayeti')).toBeTruthy();
    expect(within(result).getByRole('link', { name: 'Destek Kişisi' }).getAttribute('href')).toBe(
      `/admin/kullanicilar/${ACTOR}`,
    );
    expect(urls[0]!.search).toBe('');
    expect(bodies[0]).toEqual({
      occurred_from: '2026-09-27',
      occurred_to: '2026-10-26',
      break_glass: true,
      actor_user_id: ACTOR,
      resource_type: 'student_profile',
      limit: 25,
    });
    expect(navigationMock.router.push).not.toHaveBeenCalled();
    expect(window.location.search).toBe('');
  });
});

describe('AuditSearch: son 7 gün (WEB-198)', () => {
  it('açılışta arama yok; düğme bugün dahil 7 günü arar, tarihleri forma yazar, öteki ölçütü korur', async () => {
    const bodies: unknown[] = [];
    server.use(
      getAdminQueryAuditEventsMockHandler(async ({ request }) => {
        bodies.push(await request.json());
        return { items: [] };
      }),
    );
    renderWithProviders(<AuditSearch from="2026-09-27" to="2026-10-26" today="2026-10-26" />);
    const u = userEvent.setup();
    await u.selectOptions(screen.getByLabelText('Sonuç'), 'denied');
    expect(bodies).toEqual([]);
    const button = screen.getByRole('button', { name: 'Son 7 günü göster' });
    button.focus();
    await u.keyboard('{Enter}');
    expect(await screen.findByText('Bu ölçütlere uyan kayıt yok.')).toBeTruthy();
    expect(bodies).toEqual([
      { occurred_from: '2026-10-20', occurred_to: '2026-10-26', outcome: 'denied', limit: 25 },
    ]);
    expect((screen.getByLabelText('Başlangıç') as HTMLInputElement).value).toBe('2026-10-20');
    expect(document.activeElement).toBe(button);
    expect(window.location.search).toBe('');
  });
});

describe('EmailSuppressions', () => {
  it('okuma ve kaldırma aynı UTF-8 gerekçe başlığıyla; adres yalnız gövdede', async () => {
    const reads: Request[] = [];
    const bodies: unknown[] = [];
    const deletes: Request[] = [];
    server.use(
      getAdminQueryEmailSuppressionsMockHandler(async ({ request }) => {
        reads.push(request);
        bodies.push(await request.json());
        return {
          items: [
            {
              suppression_id: 's1',
              reason: 'hard_bounce',
              source: 'provider_webhook',
              created_at: '2026-10-20T10:00:00Z',
            },
          ],
        };
      }),
      http.delete('*/api/v1/admin/email-suppressions/:id', ({ request }) => {
        deletes.push(request);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderWithProviders(<EmailSuppressions />);
    const u = userEvent.setup();
    await u.type(screen.getByLabelText('Tam e-posta adresi'), 'ada@example.com');
    await u.type(screen.getByLabelText('Erişim gerekçesi'), 'Kullanıcı e-posta alamıyor');
    await u.click(screen.getByRole('button', { name: 'Kayıtları göster' }));
    expect(await screen.findByText(/Kalıcı teslim hatası/)).toBeTruthy();
    expect(new URL(reads[0]!.url).search).toBe('');
    expect(bodies[0]).toEqual({ email: 'ada@example.com', limit: 25 });
    const header = "UTF-8''Kullan%C4%B1c%C4%B1%20e-posta%20alam%C4%B1yor";
    expect(reads[0]!.headers.get('X-Koro-Access-Reason')).toBe(header);
    expect(decodeURIComponent(header.slice("UTF-8''".length))).toBe('Kullanıcı e-posta alamıyor');
    await u.click(screen.getByRole('button', { name: 'Listeden kaldır' }));
    await u.click(screen.getByRole('button', { name: 'Listeden kaldır' }));
    expect(await screen.findByText(/Bir kayıt kaldırıldı/)).toBeTruthy();
    expect(deletes[0]!.headers.get('X-Koro-Access-Reason')).toBe(header);
    expect(window.location.search).toBe('');
  });
});
