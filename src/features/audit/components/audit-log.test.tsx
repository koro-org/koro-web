// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import type { AuditEventDTO } from '@/lib/api/generated/model';
import { server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { AuditLog } from './audit-log';

const ORG = '0190a000-0000-7000-8000-00000000a001';
let seq = 0;
const event = (over: Partial<AuditEventDTO> = {}): AuditEventDTO => ({
  event_id: `0190a000-0000-7000-8000-${String(++seq).padStart(12, '0')}`,
  action: 'orgs.member.remove',
  actor: { user_id: '0190a000-0000-7000-8000-0000000000b1', display: 'Ayşe Demir' },
  occurred_at: '2026-10-25T10:00:00Z',
  outcome: 'success',
  ip: '203.0.113.7',
  user_agent: 'Mozilla/5.0',
  resource_type: 'org_member',
  ...over,
});

describe('AuditLog', () => {
  it('satırı gösterir; IP ve tarayıcı bilgisi gösterilmez', () => {
    renderWithProviders(
      <AuditLog
        orgId={ORG}
        query={{ from: '2026-10-01', to: '2026-10-26' }}
        first={{ items: [event(), event({ actor: {}, outcome: 'denied', reason: 'test' })] }}
      />,
    );
    expect(screen.getAllByText('Üye çıkarma')).toHaveLength(2);
    expect(screen.getAllByText('orgs.member.remove')).toHaveLength(2);
    expect(screen.getAllByText('Üyelik')).toHaveLength(2);
    expect(screen.queryByText('org_member')).toBeNull();
    expect(screen.getByText(/Ayşe Demir/)).toBeTruthy();
    expect(screen.getByText(/sistem/)).toBeTruthy();
    expect(screen.getByText(/reddedildi/)).toBeTruthy();
    expect(screen.queryByText(/203\.0\.113\.7/)).toBeNull();
    expect(screen.queryByText(/Mozilla/)).toBeNull();
  });

  it('devamı aynı süzgeçle istemcide, POST gövdesinde (BE-128)', async () => {
    const urls: string[] = [];
    const bodies: unknown[] = [];
    server.use(
      http.post('*/api/v1/orgs/:orgId/audit-events/search', async ({ request }) => {
        urls.push(request.url);
        bodies.push(await request.json());
        return HttpResponse.json({
          items: [event({ action: 'catalog.offering.university_decide' })],
        });
      }),
    );
    renderWithProviders(
      <AuditLog
        orgId={ORG}
        query={{ from: '2026-10-01', to: '2026-10-26', action: 'orgs.member.remove' }}
        first={{ items: [event()], next_cursor: 'c2' }}
      />,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Daha fazla göster' }));
    expect(await screen.findByText('catalog.offering.university_decide')).toBeTruthy();
    expect(new URL(urls[0]!).search).toBe('');
    expect(bodies[0]).toEqual({
      occurred_from: '2026-10-01',
      occurred_to: '2026-10-26',
      action: 'orgs.member.remove',
      limit: 25,
      cursor: 'c2',
    });
  });

  it('satır Go’nun kayıt kimliğiyle anahtarlanır ve doğrudan açılabilir (event_id)', () => {
    const id = '0190a000-0000-7000-8000-0000000000e1';
    const { container } = renderWithProviders(
      <AuditLog
        orgId={ORG}
        query={{ from: '2026-10-01', to: '2026-10-26' }}
        first={{ items: [event({ event_id: id })] }}
      />,
    );
    expect(container.querySelector(`li#denetim-${id}`)).not.toBeNull();
  });

  it('boş aralık', () => {
    renderWithProviders(
      <AuditLog
        orgId={ORG}
        query={{ from: '2026-10-01', to: '2026-10-26' }}
        first={{ items: [] }}
      />,
    );
    expect(screen.getByText('Bu aralıkta kayıt yok.')).toBeTruthy();
  });
});
