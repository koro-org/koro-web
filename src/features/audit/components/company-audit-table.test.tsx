// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { AuditEventDTO } from '@/lib/api/generated/model';
import { renderWithProviders } from '@/test/render';

import { CompanyAuditTable } from './company-audit-table';

const event = (
  n: number,
  outcome: AuditEventDTO['outcome'],
  action: string,
  resource_type?: string,
): AuditEventDTO => ({
  event_id: `0190a000-0000-7000-8000-00000000000${n}`,
  action,
  actor: { display: 'Ayşe Demir' },
  occurred_at: '2026-10-25T10:00:00Z',
  outcome,
  resource_type,
});

describe('CompanyAuditTable', () => {
  it('reddedilen ve başarısız denemede sonuç İşlem hücresinde yazar; başarılı kayıtta yazmaz', () => {
    renderWithProviders(
      <CompanyAuditTable
        orgId="0190a000-0000-7000-8000-00000000a001"
        query={{ from: '2026-10-01', to: '2026-10-26' }}
        first={{
          items: [
            event(1, 'success', 'orgs.member.remove', 'org_member'),
            event(2, 'denied', 'orgs.org.update', 'future_type'),
            event(3, 'failure', 'files.upload.complete'),
          ],
        }}
      />,
    );
    const cell = (name: string) => within(screen.getByText(name).closest('td')!);
    expect(cell('Üye çıkarma').queryByText(/başarılı|reddedildi|başarısız/)).toBeNull();
    expect(cell('Kuruluş profilini düzenleme').getByText('reddedildi')).toBeTruthy();
    expect(cell('Dosya yüklemeyi tamamlama').getByText('başarısız')).toBeTruthy();
    const target = (name: string) => screen.getByText(name).closest('tr')!.lastElementChild!;
    expect(target('Üye çıkarma').textContent).toBe('Üyelik');
    expect(target('Kuruluş profilini düzenleme').textContent).toBe('future_type');
    expect(target('Dosya yüklemeyi tamamlama').textContent).toBe('—');
  });
});
