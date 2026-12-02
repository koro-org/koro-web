// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/render';

const push = vi.hoisted(() => vi.fn());
vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn() }),
}));

const { OrgSwitcher } = await import('./org-switcher');

beforeAll(() => {
  // cmdk ve Radix'in jsdom'da olmayan tarayıcı API'leri.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  Element.prototype.scrollIntoView ??= () => undefined;
});

beforeEach(() => push.mockReset());

const club = (n: number) => ({ orgId: `c${n}`, name: `Kulüp ${n}`, href: `/kulup/c${n}` });

describe('OrgSwitcher (WEB-096)', () => {
  it('kurumun adı ve türü görünür; açılınca türe göre gruplu liste ve "Kişisel alana dön"', async () => {
    renderWithProviders(
      <OrgSwitcher
        current={{ orgId: 'c1', name: 'Kulüp 1', kind: 'club' }}
        groups={[
          { kind: 'club', orgs: [club(1), club(2)] },
          { kind: 'company', orgs: [{ orgId: 's1', name: 'Acme', href: '/sirket/s1' }] },
          { kind: 'university', orgs: [] },
        ]}
        personalHref="/panel"
      />,
    );
    const trigger = screen.getByRole('button', { name: 'Kulüp 1, kurumu değiştir' });
    expect(trigger.textContent).toContain('Kulüp');
    await userEvent.click(trigger);
    const list = screen.getByRole('listbox');
    expect(within(list).getByRole('group', { name: 'Kulüplerim' })).toBeTruthy();
    expect(within(list).getByRole('group', { name: 'Şirketlerim' })).toBeTruthy();
    expect(within(list).queryByRole('group', { name: 'Üniversitelerim' })).toBeNull();
    // Beş ya da daha az kurumda arama kutusu yok.
    expect(screen.queryByRole('combobox')).toBeNull();
    await userEvent.click(within(list).getByRole('option', { name: 'Acme' }));
    expect(push).toHaveBeenCalledWith('/sirket/s1');
  });

  it('5’ten fazla kurumda arama; aramada "Kişisel alana dön" kalır', async () => {
    renderWithProviders(
      <OrgSwitcher
        current={{ orgId: 'c1', name: 'Kulüp 1', kind: 'club' }}
        groups={[{ kind: 'club', orgs: [1, 2, 3, 4, 5, 6].map(club) }]}
        personalHref="/panel"
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Kulüp 1, kurumu değiştir' }));
    await userEvent.type(screen.getByRole('combobox'), 'kulup 6');
    const list = screen.getByRole('listbox');
    expect(
      within(list)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Kulüp 6', 'Kişisel alana dön']);
    await userEvent.click(within(list).getByRole('option', { name: 'Kişisel alana dön' }));
    expect(push).toHaveBeenCalledWith('/panel');
  });
});
