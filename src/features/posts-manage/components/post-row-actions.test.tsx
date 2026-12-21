// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getDeletePostMockHandler,
  getPublishPostMockHandler,
} from '@/lib/api/generated/endpoints/feed/feed.msw';
import {
  getCancelDispatchMockHandler,
  getCancelDispatchResponseMock,
  getCreateDispatchMockHandler,
  getCreateDispatchResponseMock,
} from '@/lib/api/generated/endpoints/outreach/outreach.msw';
import { CancelDispatch } from '@/features/outreach/components/cancel-dispatch';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { type PostRow } from '../post-status';
import { PostRowActions } from './post-row-actions';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0190a000-0000-7000-8000-00000000c001';
const POST = '0190a000-0000-7000-8000-00000000a001';
const DISPATCH = '0190a000-0000-7000-8000-00000000d001';

const row = (over: Partial<PostRow> = {}): PostRow => ({
  post_id: POST,
  status: 'draft',
  audience_kind: 'public',
  commercial_flag: false,
  title: 'Tanışma',
  ...over,
});

beforeEach(() => navigationMock.router.refresh.mockClear());

describe('gönderi satırı eylemleri', () => {
  it('taslak yayımlanır; yeni org’un gönderisi onaya düşerse söylenir', async () => {
    server.use(getPublishPostMockHandler({ post_id: POST, status: 'pending_review' }));
    renderWithProviders(<PostRowActions orgId={ORG} kind="club" post={row()} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Yayımla' }));
    expect(screen.getByText('“Tanışma” yayımlansın mı?')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Yayımla' }));
    expect(await screen.findByText(/Koro ekibinin onayına gönderildi/)).toBeTruthy();
    expect(navigationMock.router.refresh).toHaveBeenCalled();
  });

  it('taranmamış görsel yayını durdurur (çevrili hata)', async () => {
    server.use(
      problem('post', '/api/v1/posts/:postId/publish', { status: 409, code: 'files.not_clean' }),
    );
    renderWithProviders(<PostRowActions orgId={ORG} kind="club" post={row()} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Yayımla' }));
    await user.click(screen.getByRole('button', { name: 'Yayımla' }));
    expect((await screen.findByRole('alert')).textContent).toContain('virüs taramasından');
  });

  it('yayımlanmış gönderi silinmez, yayından kaldırılır', async () => {
    let deleted = 0;
    server.use(getDeletePostMockHandler(() => void (deleted += 1)));
    renderWithProviders(
      <PostRowActions orgId={ORG} kind="club" post={row({ status: 'published' })} />,
    );
    const user = userEvent.setup();
    expect(screen.queryByRole('button', { name: 'Yayımla' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Taslağı sil' })).toBeNull();
    await user.click(screen.getByText('Diğer işlemler'));
    await user.click(screen.getByRole('button', { name: 'Yayından kaldır' }));
    expect(deleted).toBe(0);
    await user.click(screen.getByRole('button', { name: 'Yayından kaldır' }));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(deleted).toBe(1);
  });

  it('ayrıntı sayfasında silinen taslak listeye döner (removedHref)', async () => {
    server.use(getDeletePostMockHandler(() => undefined));
    navigationMock.router.push.mockClear();
    renderWithProviders(
      <PostRowActions orgId={ORG} kind="club" post={row()} removedHref="/kulup/x/duyurular" />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByText('Diğer işlemler'));
    await user.click(screen.getByRole('button', { name: 'Taslağı sil' }));
    await user.click(screen.getByRole('button', { name: 'Taslağı sil' }));
    await waitFor(() =>
      expect(navigationMock.router.push).toHaveBeenCalledWith('/kulup/x/duyurular'),
    );
  });

  it('dağıtımı olan hedefli gönderide yeni bildirim düğmesi yok', () => {
    renderWithProviders(
      <PostRowActions
        orgId={ORG}
        kind="club"
        post={row({ status: 'published', audience_kind: 'segment', dispatch_id: DISPATCH })}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Kitleye bildirim planla' })).toBeNull();
    expect(screen.getByText('Yayından kaldır').closest('details')?.open).toBe(false);
  });

  it('hedefli gönderide kitleye bildirim: kanallar, Idempotency-Key, ayrıntı bağlantısı', async () => {
    const created = recorder();
    const keys: (string | null)[] = [];
    server.use(
      getCreateDispatchMockHandler(async (info) => {
        await created.record(info);
        keys.push(info.request.headers.get('idempotency-key'));
        return { ...getCreateDispatchResponseMock(), dispatch_id: DISPATCH };
      }),
    );
    renderWithProviders(
      <PostRowActions orgId={ORG} kind="club" post={row({ audience_kind: 'segment' })} />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Kitleye bildirim planla' }));
    expect(screen.getByRole('checkbox', { name: 'Uygulama içi' })).toBeTruthy();
    await user.click(screen.getByRole('checkbox', { name: 'Anlık bildirim' }));
    await user.click(screen.getByRole('button', { name: 'Bildirimi planla' }));
    const link = await screen.findByRole('link', { name: 'Gönderimi gör' });
    expect(link.getAttribute('href')).toBe(`/kulup/${ORG}/duyurular?gonderim=${DISPATCH}`);
    expect(created.bodies).toEqual([{ channels: ['push'] }]);
    expect(keys[0]).toBeTruthy();
  });

  it('sponsorlu gönderinin bildiriminde uygulama içi yok; ikinci bildirim çevrili hata', async () => {
    server.use(
      problem('post', '/api/v1/posts/:postId/dispatches', {
        status: 409,
        code: 'outreach.dispatch_exists',
      }),
    );
    renderWithProviders(
      <PostRowActions
        orgId={ORG}
        kind="club"
        post={row({ audience_kind: 'segment', commercial_flag: true })}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Kitleye bildirim planla' }));
    expect(screen.queryByRole('checkbox', { name: 'Uygulama içi' })).toBeNull();
    expect(screen.getByText(/yalnız ticari ileti izni veren/)).toBeTruthy();
    await user.click(screen.getByRole('checkbox', { name: 'E-posta' }));
    await user.click(screen.getByRole('button', { name: 'Bildirimi planla' }));
    expect(await screen.findByText(/zaten bir bildirim planlandı/)).toBeTruthy();
  });

  it('planlanmış dağıtım onay penceresiyle iptal edilir (ilk odak "Gönderim kalsın")', async () => {
    let cancelled = 0;
    server.use(
      getCancelDispatchMockHandler(() => {
        cancelled += 1;
        return { ...getCancelDispatchResponseMock(), status: 'cancelled' };
      }),
    );
    renderWithProviders(<CancelDispatch orgId={ORG} dispatchId={DISPATCH} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Gönderimi iptal et' }));
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Gönderimi iptal etmek istiyor musun?',
    });
    expect(document.activeElement).toBe(
      within(dialog).getByRole('button', { name: 'Gönderim kalsın' }),
    );
    await user.click(within(dialog).getByRole('button', { name: 'Gönderimi iptal et' }));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(cancelled).toBe(1);
  });
});
