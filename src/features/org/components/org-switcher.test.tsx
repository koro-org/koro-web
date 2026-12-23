// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/render';

const push = vi.hoisted(() => vi.fn());
const refresh = vi.hoisted(() => vi.fn());
vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), refresh }),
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

beforeEach(() => {
  push.mockReset();
  refresh.mockReset();
});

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
    const trigger = screen.getByRole('button', { name: 'Kulüp 1 Kulüp (kuruluşu değiştir)' });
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
    await userEvent.click(
      screen.getByRole('button', { name: 'Kulüp 1 Kulüp (kuruluşu değiştir)' }),
    );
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

  it('WEB-178 K12: aynı adlı iki kulüp üniversite ve görevle ayrılır; uzun ad kırpılmaz', async () => {
    const long = 'Endüstri Mühendisliği ve Yöneylem Araştırmaları Topluluğu';
    renderWithProviders(
      <OrgSwitcher
        current={{ orgId: 's1', name: 'Acme', kind: 'company' }}
        groups={[
          {
            kind: 'club',
            orgs: [
              { ...club(1), name: 'Robotik Kulübü', role: 'club_admin', university: 'ODTÜ' },
              { ...club(2), name: 'Robotik Kulübü', role: 'club_admin', university: 'İTÜ' },
              { ...club(3), name: `${long} (Ankara)`, role: 'club_admin' },
              { ...club(4), name: `${long} (İzmir)`, role: 'club_admin' },
            ],
          },
          {
            kind: 'company',
            orgs: [{ orgId: 's1', name: 'Acme', href: '/sirket/s1', role: 'recruiter' }],
          },
        ]}
        personalHref="/panel"
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Acme Şirket (kuruluşu değiştir)' }));
    const options = within(screen.getByRole('listbox'))
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(options).toEqual([
      'Robotik KulübüKulüp yöneticisi · ODTÜ',
      'Robotik KulübüKulüp yöneticisi · İTÜ',
      `${long} (Ankara)Kulüp yöneticisi`,
      `${long} (İzmir)Kulüp yöneticisi`,
      'Acmeİşe alım',
      'Kişisel alana dön',
    ]);
    expect(screen.getByText(`${long} (İzmir)`).className).not.toMatch(/truncate/);
    await userEvent.click(screen.getByRole('option', { name: /İTÜ/ }));
    expect(push).toHaveBeenCalledWith('/kulup/c2');
  });

  it('WEB-178 K12: liste okunamadıysa "kurum yok" değil, hata ve yeniden deneme', async () => {
    renderWithProviders(
      <OrgSwitcher
        current={{ orgId: 'c1', name: 'Kulüp 1', kind: 'club' }}
        groups={[{ kind: 'club', orgs: [] }]}
        failed
        personalHref="/panel"
      />,
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Kulüp 1 Kulüp (kuruluşu değiştir)' }),
    );
    expect(screen.getByRole('status').textContent).toBe('Kuruluşların yüklenemedi.');
    expect(screen.queryByText('Kuruluş bulunamadı.')).toBeNull();
    await userEvent.click(screen.getByRole('option', { name: 'Yeniden dene' }));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
  });
});
