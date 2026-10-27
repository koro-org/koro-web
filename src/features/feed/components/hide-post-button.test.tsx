// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getHidePostMockHandler } from '@/lib/api/generated/endpoints/feed/feed.msw';
import tr from '@/messages/tr.json';
import { problem, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { HidePostButton } from './hide-post-button';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const POST = '0192f0a4-2222-7000-8000-000000000002';

beforeEach(() => navigationMock.router.refresh.mockClear());

describe('HidePostButton', () => {
  it('akışta: geri alınamaz uyarısı → evet → POST hide + sayfa yenilenir (kart düşer)', async () => {
    const calls: string[] = [];
    server.use(
      getHidePostMockHandler(
        ({ request }) => void calls.push(`${request.method} ${new URL(request.url).pathname}`),
      ),
    );
    const user = userEvent.setup();
    renderWithProviders(<HidePostButton postId={POST} refresh />);
    await user.click(screen.getByRole('button', { name: 'Akışımda gösterme' }));
    expect(screen.getByRole('group', { name: tr.feed.hide.confirm })).toBeTruthy();
    expect(calls).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Evet: Akışımda gösterme' }));
    await vi.waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalledTimes(1));
    expect(calls).toEqual([`POST /api/v1/posts/${POST}/hide`]);
  });

  it('gönderi sayfasında: yerinde durum, sayfa yenilenmez', async () => {
    server.use(getHidePostMockHandler());
    const user = userEvent.setup();
    renderWithProviders(<HidePostButton postId={POST} refresh={false} />);
    await user.click(screen.getByRole('button', { name: 'Akışımda gösterme' }));
    await user.click(screen.getByRole('button', { name: 'Evet: Akışımda gösterme' }));
    expect((await screen.findByRole('status')).textContent).toBe(tr.feed.hide.done);
    expect(navigationMock.router.refresh).not.toHaveBeenCalled();
  });

  it('görünmeyen gönderi (404): okur dilinde hata, düğme yerinde', async () => {
    server.use(problem('post', `/api/v1/posts/${POST}/hide`, { status: 404, code: 'not_found' }));
    const user = userEvent.setup();
    renderWithProviders(<HidePostButton postId={POST} refresh />);
    await user.click(screen.getByRole('button', { name: 'Akışımda gösterme' }));
    await user.click(screen.getByRole('button', { name: 'Evet: Akışımda gösterme' }));
    expect((await screen.findByRole('alert')).textContent).toBe(tr.readerErrors.not_found);
    expect(screen.getByRole('button', { name: 'Akışımda gösterme' })).toBeTruthy();
    expect(navigationMock.router.refresh).not.toHaveBeenCalled();
  });
});
