// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { SuzgecGonder, SuzgecMetinGonder } from './suzgec-gonder';

describe('SuzgecGonder (WEB-195)', () => {
  it('sunucu HTML’inde yalnız `<noscript>` içinde gönder düğmesi vardır', () => {
    const html = renderToString(<SuzgecGonder>Uygula</SuzgecGonder>);
    expect(html).toMatch(/^<noscript><button type="submit"[^>]*>Uygula<\/button><\/noscript>$/);
  });

  it('tarayıcıda (JS açık) düğme çizilmez', () => {
    render(<SuzgecGonder>Uygula</SuzgecGonder>);
    expect(screen.queryByRole('button', { name: 'Uygula' })).toBeNull();
  });
});

describe('SuzgecMetinGonder (WEB-195)', () => {
  it('metin alanlı formda düğme hep DOM’dadır (Enter); adresteki metin süzgeci işaretlenir', () => {
    const { rerender } = render(<SuzgecMetinGonder aktif={false}>Uygula</SuzgecMetinGonder>);
    const button = screen.getByRole('button', { name: 'Uygula' });
    expect(button.getAttribute('type')).toBe('submit');
    expect(button.hasAttribute('data-aktif')).toBe(false);
    rerender(<SuzgecMetinGonder aktif>Uygula</SuzgecMetinGonder>);
    expect(button.hasAttribute('data-aktif')).toBe(true);
  });
});
