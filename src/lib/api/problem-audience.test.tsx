// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { QueryStatus } from '@/components/actions/query-status';
import en from '@/messages/en.json';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

import { ApiError } from './http';
import { ProblemAudienceProvider } from './problem-audience';

function failed(code: string) {
  return {
    isPending: false,
    isError: true,
    error: new ApiError(409, { code, status: 409 }),
    refetch: () => undefined,
  };
}

describe('WEB-026 hata metninin okuru', () => {
  it('satıcı yüzeyi (sağlayıcı yok) satıcı metnini gösterir', () => {
    renderWithProviders(<QueryStatus query={failed('catalog.payee_not_active')} loading="…" />);
    expect(screen.getByRole('alert').textContent).toContain(tr.errors.catalog.payee_not_active);
  });

  it('alıcı yüzeyi alıcı metnini gösterir (tr + en)', () => {
    const ui = (
      <ProblemAudienceProvider audience="buyer">
        <QueryStatus query={failed('catalog.no_commerce_policy')} loading="…" />
      </ProblemAudienceProvider>
    );
    const { unmount } = renderWithProviders(ui);
    expect(screen.getByRole('alert').textContent).toContain(tr.buyerErrors.catalog.no_commerce_policy);
    unmount();
    renderWithProviders(ui, { locale: 'en' });
    expect(screen.getByRole('alert').textContent).toContain(en.buyerErrors.catalog.no_commerce_policy);
  });

  it('alıcı metni olmayan kod alıcı yüzeyinde de errors.<kod> metnine düşer', () => {
    renderWithProviders(
      <ProblemAudienceProvider audience="buyer">
        <QueryStatus query={failed('catalog.sold_out')} loading="…" />
      </ProblemAudienceProvider>,
    );
    expect(screen.getByRole('alert').textContent).toContain(tr.errors.catalog.sold_out);
  });
});
