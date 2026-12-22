// @vitest-environment jsdom
import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createTranslator } from 'next-intl';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { navItems, pageCommands } from '@/components/shell/panel-nav';
import type { QueueStats } from '@/lib/api/generated/model';
import { ADMIN_PATHS as A } from '@/lib/routes';
import en from '@/messages/en.json';
import tr from '@/messages/tr.json';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { adminPanelNav } from './panel-nav';
import { canHint } from './roles';

const route = vi.hoisted(() => ({ path: '/admin', query: '' }));
vi.mock('@/i18n/navigation', async () => ({
  ...(await import('@/test/navigation-mock')).navigationMock,
  usePathname: () => route.path,
}));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(route.query) }));
vi.mock('@/lib/api/generated/endpoints/identity/identity', () => ({
  adminQueryUsers: vi.fn().mockResolvedValue({ status: 200, data: { items: [] } }),
}));
vi.mock('@/lib/api/generated/endpoints/orgs/orgs', () => ({
  adminListOrgs: vi.fn().mockResolvedValue({ status: 200, data: { items: [] } }),
}));

const { adminQueryUsers } = await import('@/lib/api/generated/endpoints/identity/identity');
const { adminListOrgs } = await import('@/lib/api/generated/endpoints/orgs/orgs');
const { PanelShell } = await import('@/components/shell/panel-shell');
const { AdminRecordSearch } = await import('./components/admin-record-search');

function panel(role: string, locale: 'tr' | 'en' = 'tr', queues: QueueStats | null = null) {
  return adminPanelNav(
    [role],
    queues,
    createTranslator({ locale, messages: locale === 'tr' ? tr : en, namespace: 'admin' }),
  );
}

function draw(role = 'platform_admin', queues: QueueStats | null = null) {
  const user = userEvent.setup();
  renderWithProviders(
    <PanelShell
      {...panel(role, 'tr', queues)}
      brand={null}
      userMenu={null}
      commandExtras={
        <AdminRecordSearch
          users={canHint([role], 'userSearch')}
          orgs={canHint([role], 'orgList')}
        />
      }
    >
      <main id="main" />
    </PanelShell>,
  );
  return user;
}

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  Element.prototype.scrollIntoView ??= () => undefined;
});

beforeEach(() => {
  vi.clearAllMocks();
  route.path = A.home;
  route.query = '';
});

describe('yönetim menüsü', () => {
  it('platform yöneticisi yedi satırdan 21 bağlantıya klavyeyle erişir', async () => {
    const user = draw();
    const menu = within(screen.getByRole('navigation', { name: 'Panel menüsü' }));
    const groups = menu.getAllByRole('button', { expanded: false });
    expect(groups.map((g) => g.textContent)).toEqual([
      'İncelemeler',
      'Kişiler ve kuruluşlar',
      'Etkinlik toplama',
      'Finans',
      'KVKK',
      'Denetim ve ayarlar',
    ]);
    expect(menu.getAllByRole('link')).toHaveLength(1);
    for (const group of groups) {
      group.focus();
      await user.keyboard('{Enter}');
      const list = document.getElementById(group.getAttribute('aria-controls')!)!;
      for (const link of within(list).getAllByRole('link')) {
        await user.tab();
        expect(document.activeElement).toBe(link);
      }
    }
    expect(menu.getAllByRole('link')).toHaveLength(21);
  });

  it('mobil menü etkin filtreyi açar, Escape odağı düğmeye geri verir', async () => {
    route.path = A.orgs;
    route.query = 'vergi-incelemesi=1';
    const user = draw();
    const button = screen.getByRole('button', { name: 'Menü' });
    await user.click(button);
    const sheet = within(await screen.findByRole('dialog', { name: 'Menü' }));
    expect(sheet.getByRole('button', { expanded: true }).textContent).toBe('İncelemeler');
    expect(sheet.getByRole('link', { name: 'Doğrulama', current: true })).toBeTruthy();
    await user.keyboard('{Escape}');
    await vi.waitFor(() => expect(document.activeElement).toBe(button));
  });

  it('diğer rollerde yalnız görünen sekme ve işlemler aranır', () => {
    const pages = (role: string) => pageCommands(panel(role).nav).map((p) => p.href);
    expect(pages('finance_admin')).not.toContain(A.orgs);
    expect(pages('support')).not.toContain(A.finance.payments);
    expect(pages('dpo')).not.toContain(A.importedEvents);
    expect(pages('moderator')).not.toContain(A.eduVerifications);
    expect(pages('platform_admin')).not.toContain(A.finance.payables);
    expect(pages('talent_auditor')).toContain(A.talentDistribution);
    expect(pages('club_admin')).toEqual([]);
    expect(navItems(panel('platform_admin', 'en').nav)).toHaveLength(21);
  });
});

describe('görev adıyla yönetim araması', () => {
  it('başvuru kartındaki sayı ve metinle aynı filtreli hedefi açar', async () => {
    const user = draw('support', {
      oldest_waiting_at: {} as QueueStats['oldest_waiting_at'],
      org_reviews: 3,
      tax_id_reviews: 0,
      club_claims: 0,
      student_documents: 0,
      content_reports: null,
      kvkk_requests: null,
    });
    await user.keyboard('{Control>}k{/Control}');
    await screen.findByRole('combobox');
    await user.keyboard('3 kuruluş başvurusu inceleme bekliyor{Enter}');
    expect(navigationMock.router.push).toHaveBeenCalledWith(A.orgs + '?durum=pending_review');
    expect(adminQueryUsers).not.toHaveBeenCalled();
  });

  it.each([
    ['support', 'Kuruluş onayı', A.orgs + '?durum=pending_review'],
    ['support', 'Kuruluş başvurularını incele', A.orgs + '?durum=pending_review'],
    ['support', 'Kuruluş başvuruları', A.orgs + '?durum=pending_review'],
    ['support', 'ogrenci belgeleri', A.eduVerifications],
    ['support', 'Kulüp sahiplenme', A.clubClaims + '?durum=pending'],
    ['support', 'Ayarlar', A.emailSuppressions],
    ['moderator', 'Doğrulama', A.orgs + '?vergi-incelemesi=1'],
    ['moderator', 'Ön onay', A.reviewQueue],
    ['platform_admin', 'Gönderi ön onayı', A.reviewQueue],
    ['platform_admin', 'Onay bekleyen etkinlikler', A.importedEvents],
    ['platform_admin', 'Etkinlik onayları', A.importedEvents],
    ['platform_admin', 'Kuruluşlar', A.orgs],
    ['platform_admin', 'Kuruluşların finans bilgileri', A.finance.orgs],
    ['platform_admin', 'Ekip ve roller', A.platformRoles],
    ['platform_admin', 'KVKK ikinci onay', A.dataRequests],
    ['finance_admin', 'Eşleşmeyen havaleler', A.finance.transfers + '?durum=unmatched'],
    ['finance_admin', 'Onay bekleyen iadeler', A.finance.refunds + '?durum=requested'],
    ['finance_admin', 'Hakedişe hazır kalemler', A.finance.payables],
    ['dpo', 'KVKK talepleri', A.dataRequests],
  ])('%s · %s + Enter', async (role, search, href) => {
    const user = draw(role);
    await user.keyboard('{Control>}k{/Control}');
    await screen.findByRole('combobox');
    await user.keyboard(search + '{Enter}');
    expect(navigationMock.router.push).toHaveBeenCalledWith(href);
    expect(adminQueryUsers).not.toHaveBeenCalled();
  });

  it('e-posta kuruluş aramasına gitmez, kullanıcı sorgusu açık seçim bekler', async () => {
    const user = draw('support');
    await user.keyboard('{Control>}k{/Control}');
    const input = await screen.findByRole('combobox');
    vi.useFakeTimers();
    try {
      fireEvent.change(input, { target: { value: 'kulüp' } });
      await act(() => vi.advanceTimersByTimeAsync(300));
      expect(adminListOrgs).toHaveBeenCalledTimes(1);
      fireEvent.change(input, { target: { value: 'ornek' } });
      fireEvent.change(input, { target: { value: 'ornek@example.org' } });
      await act(() => vi.advanceTimersByTimeAsync(300));
      expect(adminListOrgs).toHaveBeenCalledTimes(1);
      expect(adminQueryUsers).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
    await user.click(screen.getByRole('option', { name: /Kullanıcılarda ara/ }));
    expect(adminQueryUsers).toHaveBeenCalledWith(
      expect.objectContaining({ q: 'ornek@example.org' }),
      expect.anything(),
    );
  });

  it('KVKK rolünde canlı kuruluş sorgusu yok, kullanıcı yalnız açık seçimle aranır', async () => {
    const user = draw('dpo');
    await user.click(screen.getByRole('button', { name: 'Menüde ara' }));
    await user.keyboard('deneme');
    expect(adminQueryUsers).not.toHaveBeenCalled();
    await user.click(screen.getByRole('option', { name: /Kullanıcılarda ara/ }));
    expect(adminQueryUsers).toHaveBeenCalledTimes(1);
    expect(adminListOrgs).not.toHaveBeenCalled();
    expect(await screen.findByText('Kullanıcı bulunamadı.')).toBeTruthy();
  });
});
