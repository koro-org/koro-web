// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/render';

import { KulupSatiri } from './kulup-satiri';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

describe('KulupSatiri (Kulüplerim)', () => {
  const org = { org_id: 'c1', kind: 'club', name: 'Güzel Sanatlar Kulübü', slug: 'gsk' };
  it('"Üniversite · durum": kısa ad, yoksa tam ad, o da yoksa yalnız durum (BE-242, BE-248)', () => {
    const line = () => screen.getByRole('listitem').textContent;
    const view = renderWithProviders(
      <KulupSatiri
        org={{ ...org, university: { name: 'İstanbul Teknik Üniversitesi', short_name: 'İTÜ' } }}
        detail="Takip ediyorsun"
      />,
    );
    expect(line()).toMatch(/İTÜ ·Takip ediyorsun$/);
    view.rerender(
      <KulupSatiri org={{ ...org, university: { name: 'Örnek Üniversitesi' } }} detail="Üyesin" />,
    );
    expect(line()).toMatch(/Örnek Üniversitesi ·Üyesin$/);
    view.rerender(<KulupSatiri org={org} detail="Üyesin" />);
    expect(line()).toMatch(/KulübüÜyesin$/);
  });
});
