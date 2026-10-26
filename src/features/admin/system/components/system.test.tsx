// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getAdminListAuditEventsMockHandler } from '@/lib/api/generated/endpoints/audit/audit.msw';
import { getAdminListEmailSuppressionsMockHandler } from '@/lib/api/generated/endpoints/notify/notify.msw';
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
  it('arama yalnız düğmeyle; boş süzgeç gönderilmez, ölçütler adrese yazılmaz', async () => {
    const urls: URL[] = [];
    server.use(
      getAdminListAuditEventsMockHandler(({ request }) => {
        urls.push(new URL(request.url));
        return {
          items: [
            {
              event_id: '0190a000-0000-7000-8000-0000000000e1',
              action: 'students.profile.read_admin',
              outcome: 'success',
              occurred_at: '2026-10-25T09:00:00Z',
              actor: { user_id: ACTOR, display: 'Destek Kişisi' },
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
    await u.click(screen.getByRole('button', { name: 'Ara' }));
    const result = await screen.findByRole('region', { name: 'Kayıtlar' });
    expect(within(result).getByText('Sifre sifirlama sikayeti')).toBeTruthy();
    expect(within(result).getByRole('link', { name: 'Destek Kişisi' }).getAttribute('href')).toBe(
      `/admin/kullanicilar/${ACTOR}`,
    );
    expect(Object.fromEntries(urls[0]!.searchParams)).toEqual({
      occurred_from: '2026-09-27',
      occurred_to: '2026-10-26',
      break_glass: 'true',
      actor_user_id: ACTOR,
      limit: '25',
    });
    expect(navigationMock.router.push).not.toHaveBeenCalled();
    expect(window.location.search).toBe('');
  });
});

describe('EmailSuppressions', () => {
  it('okuma ve kaldırma aynı gerekçe başlığıyla; adres yalnız istekte', async () => {
    const reads: Request[] = [];
    const deletes: Request[] = [];
    server.use(
      getAdminListEmailSuppressionsMockHandler(({ request }) => {
        reads.push(request);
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
    await u.click(screen.getByRole('button', { name: 'Oku' }));
    expect(await screen.findByText(/Kalıcı teslim hatası/)).toBeTruthy();
    expect(new URL(reads[0]!.url).searchParams.get('email')).toBe('ada@example.com');
    expect(reads[0]!.headers.get('X-Koro-Access-Reason')).toBe('Kullanici e-posta alamiyor');
    await u.click(screen.getByRole('button', { name: 'Listeden kaldır' }));
    await u.click(screen.getByRole('button', { name: 'Evet: Listeden kaldır' }));
    expect(await screen.findByText(/Bir kayıt kaldırıldı/)).toBeTruthy();
    expect(deletes[0]!.headers.get('X-Koro-Access-Reason')).toBe('Kullanici e-posta alamiyor');
    expect(window.location.search).toBe('');
  });
});
