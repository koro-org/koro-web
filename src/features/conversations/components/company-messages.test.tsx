// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { createTranslator } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { orgPanelPaths } from '@/lib/routes';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

import { loadCompanyMessages } from './company-messages';

const read = vi.hoisted(() => vi.fn());
vi.mock('@/features/me/server/fetch', () => ({ fetchMine: read }));
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('../use-live', () => ({ useConversationLive: vi.fn(), usePageVisible: () => true }));
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace?: string) =>
    createTranslator({ locale: 'tr', messages: tr, namespace: namespace as never }),
}));

const orgId = '0190a000-0000-7000-8000-00000000c001';
const ctx = { orgId, paths: orgPanelPaths('company', orgId) };
const company = ctx.paths.company;
const empty = { items: [] };
const available = {
  items: [
    {
      conversation_id: '0190a000-0000-7000-8000-00000000d001',
      last_activity_at: '2026-12-19T10:00:00Z',
      subject: 'Etkinlik duyurusu',
      status: 'open',
      unread_count: 0,
    },
  ],
};

beforeEach(() => {
  read.mockReset();
});

describe('şirket konuşma sekmeleri', () => {
  it('kapalı sekmesi boşken yalnız açık listeye yöneltir, dolu listede seçim sunar', async () => {
    read.mockResolvedValueOnce(empty).mockResolvedValueOnce(available);
    const { unmount } = renderWithProviders(<>{await loadCompanyMessages(ctx, 'closed', 'Seç')}</>);
    expect(screen.getByText('Kapanmış konuşman yok.')).toBeTruthy();
    expect(screen.queryByText('Seç')).toBeNull();
    expect(screen.getByRole('link', { name: 'Açık konuşmalara dön' }).getAttribute('href')).toBe(
      company.conversations,
    );
    expect(read.mock.calls[0]![0]).toContain('status=closed');
    expect(read.mock.calls[1]![0]).toContain('status=open');
    unmount();
    read.mockResolvedValueOnce(available);
    renderWithProviders(<>{await loadCompanyMessages(ctx, 'open', 'Seç')}</>);
    expect(screen.getByText('Etkinlik duyurusu')).toBeTruthy();
    expect(screen.getByText('Seç')).toBeTruthy();
    expect(read).toHaveBeenCalledTimes(3);
  });

  it('yalnız kapalı konuşmalar varsa kapalı listeye döner', async () => {
    read.mockResolvedValueOnce(empty).mockResolvedValueOnce(available);
    renderWithProviders(<>{await loadCompanyMessages(ctx, 'open', 'Seç')}</>);
    expect(screen.getByText('Açık konuşman yok.')).toBeTruthy();
    expect(screen.queryByText('Seç')).toBeNull();
    expect(screen.getByRole('link', { name: 'Kapalı konuşmaları gör' }).getAttribute('href')).toBe(
      `${company.conversations}?durum=closed`,
    );
  });

  it('iki liste boşsa talepleri, doğrudan açılan konuşmada içeriği korur', async () => {
    read.mockResolvedValue(empty);
    const { unmount } = renderWithProviders(<>{await loadCompanyMessages(ctx, 'open', 'Seç')}</>);
    expect(screen.queryByText('Seç')).toBeNull();
    expect(screen.getByRole('link', { name: 'Talepleri gör' }).getAttribute('href')).toBe(
      company.contactRequests,
    );
    unmount();
    renderWithProviders(<>{await loadCompanyMessages(ctx, 'closed', 'Ayrıntı', 'id')}</>);
    expect(screen.getByText('Ayrıntı')).toBeTruthy();
    expect(read).toHaveBeenCalledTimes(3);
  });
});
