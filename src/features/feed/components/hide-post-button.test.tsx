// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getHidePostMockHandler,
  getLikePostMockHandler,
  getUnhidePostMockHandler,
} from '@/lib/api/generated/endpoints/feed/feed.msw';
import tr from '@/messages/tr.json';
import { problem, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { HiddenPostToggle } from './hide-post-button';
import { PostActionsBar } from './post-actions-bar';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const POST = '0192f0a4-2222-7000-8000-000000000002';

beforeEach(() => navigationMock.router.refresh.mockClear());

describe('PostActionsBar: gizle (WEB-111)', () => {
  it('onay metni geri almanın yerini söyler (WEB-038)', () => {
    expect(tr.feed.hide.confirm).toMatch(
      /Gizlenenler bölümünden istediğin zaman geri getirebilirsin/,
    );
    expect(tr.feed.hide.confirm).not.toMatch(/geri alınamaz/i);
  });

  it('akışta: menü → onay penceresi → POST hide + sayfa yenilenir (kart düşer)', async () => {
    const calls: string[] = [];
    server.use(
      getHidePostMockHandler(({ request }) => {
        calls.push(new URL(request.url).pathname);
      }),
    );
    renderWithProviders(<PostActionsBar postId={POST} hide="refresh" />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: tr.feed.menu }));
    await user.click(await screen.findByRole('menuitem', { name: tr.feed.hide.action }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(tr.feed.hide.confirm)).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: tr.feed.hide.action }));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(calls).toEqual([`/api/v1/posts/${POST}/hide`]);
  });

  it('gönderi sayfasında: yerinde durum, sayfa yenilenmez', async () => {
    server.use(getHidePostMockHandler());
    renderWithProviders(<PostActionsBar postId={POST} hide="status" />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: tr.feed.menu }));
    await user.click(await screen.findByRole('menuitem', { name: tr.feed.hide.action }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: tr.feed.hide.action }));
    expect((await screen.findByRole('status')).textContent).toBe(tr.feed.hide.done);
    expect(navigationMock.router.refresh).not.toHaveBeenCalled();
  });

  it('beğen: aria-pressed ve sayı yerinde değişir', async () => {
    server.use(getLikePostMockHandler());
    renderWithProviders(<PostActionsBar postId={POST} likeCount={4} />);
    const like = screen.getByRole('button', { name: new RegExp(tr.feed.like) });
    expect(like.getAttribute('aria-pressed')).toBe('false');
    await userEvent.setup().click(like);
    await waitFor(() => expect(like.getAttribute('aria-pressed')).toBe('true'));
    expect(like.textContent).toContain('5');
  });
});

describe('HiddenPostToggle (gizlenenler, WEB-038)', () => {
  it('onaysız geri al → DELETE hide, yerinde durum; aynı düğme yeniden gizler', async () => {
    const calls: string[] = [];
    const record = ({ request }: { request: Request }) =>
      void calls.push(`${request.method} ${new URL(request.url).pathname}`);
    server.use(getUnhidePostMockHandler(record), getHidePostMockHandler(record));
    const user = userEvent.setup();
    renderWithProviders(<HiddenPostToggle postId={POST} />);
    await user.click(screen.getByRole('button', { name: tr.feed.hide.undo }));
    expect((await screen.findByRole('status')).textContent).toBe(tr.feed.hide.undone);
    expect(calls).toEqual([`DELETE /api/v1/posts/${POST}/hide`]);
    await user.click(screen.getByRole('button', { name: tr.feed.hide.action }));
    await vi.waitFor(() => expect(screen.getByRole('status').textContent).toBe(tr.feed.hide.done));
    expect(calls).toEqual([`DELETE /api/v1/posts/${POST}/hide`, `POST /api/v1/posts/${POST}/hide`]);
    expect(navigationMock.router.refresh).not.toHaveBeenCalled();
  });

  it('hata (404): okur dilinde, düğme geri al olarak kalır', async () => {
    server.use(problem('delete', `/api/v1/posts/${POST}/hide`, { status: 404, code: 'not_found' }));
    const user = userEvent.setup();
    renderWithProviders(<HiddenPostToggle postId={POST} />);
    await user.click(screen.getByRole('button', { name: tr.feed.hide.undo }));
    expect((await screen.findByRole('alert')).textContent).toBe(tr.readerErrors.not_found);
    expect(screen.getByRole('button', { name: tr.feed.hide.undo })).toBeTruthy();
  });
});
