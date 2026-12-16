// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

import { GrafikPreview } from './grafik-preview';

describe('panel grafikleri önizlemesi', () => {
  it('beyaz ve gece örneklerini panel yoğunluğunda, satır içi stilsiz çizer', () => {
    const { container } = renderWithProviders(<GrafikPreview />);
    const section = screen.getByRole('region', { name: tr.componentPreview.grafik.title });
    expect(section.getAttribute('data-density')).toBe('panel');
    expect(container.querySelector('[data-theme="gece"]')).toBeTruthy();
    expect(
      screen.getAllByRole('figure', { name: tr.componentPreview.grafik.kitleBaslik }),
    ).toHaveLength(2);
    expect(container.innerHTML).not.toMatch(/style=/);
  });
});
