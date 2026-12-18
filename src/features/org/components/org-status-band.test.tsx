// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/render';

import { OrgStatusBand } from './org-status-band';

const AT = '2026-12-18T09:00:00Z';
const SUSPENDED = 'Bu organizasyon askıya alındı; değişiklik yapılamaz.';

describe('kurum panelinin durum bandı (BE-252, WEB-134)', () => {
  it('askıda: askı metni, tarih ve kuruma yazılan gerekçe tek bantta', () => {
    renderWithProviders(
      <OrgStatusBand
        org={{ status: 'suspended', suspended_at: AT, suspension_reason: 'Tüzük eksik.' }}
      />,
    );
    const band = screen.getByRole('region', { name: 'Kurum durumu' });
    expect([...band.querySelectorAll('p')].map((p) => p.textContent)).toEqual([
      SUSPENDED,
      'Askı tarihi: 18 Ara 2026',
      'Gerekçe: Tüzük eksik.',
    ]);
    expect(screen.getAllByRole('status')).toHaveLength(1);
  });

  it('alanlar gelmiyorsa (düzenleyici olmayan okur, eski askı) yalnız bugünkü metin', () => {
    renderWithProviders(<OrgStatusBand org={{ status: 'suspended' }} />);
    expect(screen.getByRole('status').textContent).toBe(SUSPENDED);
  });

  it('gerekçesiz askıda tarih yazılır, boş gerekçe satırı çizilmez', () => {
    renderWithProviders(<OrgStatusBand org={{ status: 'suspended', suspended_at: AT }} />);
    expect(screen.getByText('Askı tarihi: 18 Ara 2026')).toBeTruthy();
    expect(screen.queryByText(/Gerekçe/)).toBeNull();
  });

  it('gerekçe düz metindir: HTML ve Markdown yorumlanmaz', () => {
    const reason = '<img src=x onerror="alert(1)"> **kalın** [bağlantı](https://evil.example)';
    const { container } = renderWithProviders(
      <OrgStatusBand org={{ status: 'suspended', suspension_reason: reason }} />,
    );
    expect(screen.getByText(`Gerekçe: ${reason}`)).toBeTruthy();
    expect(container.querySelector('img, a, strong')).toBeNull();
  });

  it('vergi kimliği reddiyle askıda kendi bandı: ret gerekçesi, ikinci askı metni yok', () => {
    renderWithProviders(
      <OrgStatusBand
        org={{
          status: 'suspended',
          suspended_at: AT,
          company: { tax_id_rejected_at: AT, tax_id_rejection_reason: 'Levha eşleşmiyor.' },
        }}
      />,
    );
    expect(screen.getByText('Gerekçe: Levha eşleşmiyor.')).toBeTruthy();
    expect(screen.queryByText(SUSPENDED)).toBeNull();
    expect(screen.getAllByRole('status')).toHaveLength(1);
  });

  it('inceleme bekleyende kendi metni; etkin kurumda bant yok', () => {
    const { container } = renderWithProviders(<OrgStatusBand org={{ status: 'active' }} />);
    expect(container.textContent).toBe('');
    renderWithProviders(<OrgStatusBand org={{ status: 'pending_review' }} />);
    expect(screen.getByRole('status').textContent).toBe('Bu organizasyon inceleme bekliyor.');
  });
});
