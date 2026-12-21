// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createTranslator } from 'next-intl';
import { type ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getGetDispatchUrl,
  getGetSegmentUrl,
} from '@/lib/api/generated/endpoints/outreach/outreach';
import { getGetPostManageUrl } from '@/lib/api/generated/endpoints/feed/feed';
import { ApiError } from '@/lib/api/http';
import { orgPanelPaths } from '@/lib/routes';
import tr from '@/messages/tr.json';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

import type { OrgContext } from '../org/server/context';
import { renderDispatchDrawer } from './server/dispatch-drawer';

const { read, back, location } = vi.hoisted(() => ({
  read: vi.fn(),
  back: vi.fn(),
  location: { pathname: '' },
}));
vi.mock('@/lib/api/server', async () => ({
  ApiError: (await import('@/lib/api/http')).ApiError,
  serverFetch: read,
}));
vi.mock('@/i18n/navigation', async () => {
  const { navigationMock: nav } = await import('@/test/navigation-mock');
  return {
    ...nav,
    useRouter: () => ({ ...nav.router, back }),
    usePathname: () => location.pathname,
  };
});
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace?: string) =>
    createTranslator({ locale: 'tr', messages: tr, namespace: namespace as never }),
}));

const ORG = '0190a000-0000-7000-8000-00000000c001';
const ID = '0190a000-0000-7000-8000-0000000000d1';
const POST = '0190a000-0000-7000-8000-0000000000a1';
const SEGMENT = '0190a000-0000-7000-8000-0000000000e1';
const paths = orgPanelPaths('company', ORG);
const ctx = { orgId: ORG, kind: 'company', paths } as unknown as OrgContext;
const D = tr.outreach.detail;
const DISPATCH = {
  dispatch_id: ID,
  post_id: POST,
  segment_id: SEGMENT,
  channels: ['push'],
  commercial: true,
  status: 'scheduled',
  created_at: '2026-12-18T09:30:00Z',
  eligible_count: null,
  consented_count: null,
  sent_count: null,
};

function answer(dispatch: unknown) {
  read.mockImplementation(async (path: string) => {
    if (path === getGetDispatchUrl(ORG, ID)) {
      if (dispatch instanceof Error) throw dispatch;
      return { status: 200, data: dispatch };
    }
    if (path === getGetPostManageUrl(ORG, POST)) {
      return { status: 200, data: { title: 'Staj ilanı' } };
    }
    // Kitle okunamadı: yalnız o satır boş kalır.
    if (path === getGetSegmentUrl(ORG, SEGMENT)) throw new ApiError(503, { code: 'unavailable' });
    throw new Error(path);
  });
}

async function draw(
  search: Record<string, string> = { gonderim: ID },
  post?: { title: string; dispatchId?: string },
) {
  const node = await renderDispatchDrawer(ctx, search, { closeHref: paths.posts, post });
  return renderWithProviders(((await resolveServerTree(node)) as ReactElement | null) ?? <></>);
}

beforeEach(() => {
  read.mockReset();
  back.mockReset();
  navigationMock.router.replace.mockReset();
  location.pathname = paths.posts;
  window.history.replaceState(null, '', `${paths.posts}?durum=published&gonderim=${ID}`);
});

describe('gönderim çekmecesi (E41)', () => {
  it('planlanan: duyurunun başlığı, sayı yok, iptal ve duyuruya bağlantı; okunamayan kitle sayfayı düşürmez', async () => {
    answer(DISPATCH);
    await draw();
    const panel = screen.getByRole('dialog', { name: D.baslik });
    expect(panel.textContent).toContain('Staj ilanı');
    expect(screen.getByRole('heading', { level: 3, name: D.planli })).toBeTruthy();
    expect(screen.getByRole('button', { name: tr.outreach.dispatch.cancel })).toBeTruthy();
    expect(screen.getByRole('link', { name: D.duyuruyuGor }).getAttribute('href')).toBe(
      paths.post(POST),
    );
  });

  it('başarısızlık nedeni görünür; bitmiş gönderim iptal edilemez', async () => {
    answer({
      ...DISPATCH,
      status: 'failed',
      started_at: DISPATCH.created_at,
      failure_reason: 'outreach.audience_too_small',
    });
    await draw();
    expect(screen.getByText(tr.outreach.dispatch.failure)).toBeTruthy();
    expect(screen.queryByRole('button', { name: tr.outreach.dispatch.cancel })).toBeNull();
  });

  it('Go 404 ve 5xx çekmecede söylenir; 403 sayfanın kapısına düşer', async () => {
    answer(new ApiError(404, { code: 'not_found' }));
    const missing = await draw();
    expect(screen.getByText(D.bulunamadi)).toBeTruthy();
    missing.unmount();
    answer(new ApiError(503, { code: 'unavailable' }));
    await draw();
    expect(screen.getByRole('alert').textContent).toContain(tr.company.insights.hata.baslik);
    answer(new ApiError(403, { code: 'forbidden' }));
    await expect(renderDispatchDrawer(ctx, { gonderim: ID }, { closeHref: '' })).rejects.toThrow();
  });

  it('parametre yoksa, bozuksa ya da duyurunun gönderimi değilse okuma ve çekmece yok', async () => {
    await draw({});
    await draw({ gonderim: 'bozuk' });
    await draw({ gonderim: ID }, { title: 'Başka duyuru', dispatchId: SEGMENT });
    expect(read).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
    // Kendi duyurusunda açılır; "Duyuruyu gör" gerekmez.
    answer(DISPATCH);
    await draw({ gonderim: ID }, { title: 'Staj ilanı', dispatchId: ID });
    expect(screen.getByRole('dialog', { name: D.baslik })).toBeTruthy();
    expect(screen.queryByRole('link', { name: D.duyuruyuGor })).toBeNull();
  });

  it('doğrudan açıldıysa kapatınca parametre yerinde düşer, süzgeç kalır; listeden açıldıysa geri gider', async () => {
    const user = userEvent.setup();
    answer(DISPATCH);
    const direct = await draw();
    await user.keyboard('{Escape}');
    expect(navigationMock.router.replace).toHaveBeenCalledWith(`${paths.posts}?durum=published`, {
      scroll: false,
    });
    expect(back).not.toHaveBeenCalled();
    direct.unmount();

    const entry = (url: string, index: number) => ({
      url: new URL(url, window.location.href).href,
      index,
    });
    const entries = [entry(`${paths.posts}?durum=published`, 0), entry(window.location.href, 1)];
    vi.stubGlobal('navigation', { currentEntry: entries[1], entries: () => entries });
    try {
      await draw();
      await user.click(screen.getAllByRole('button', { name: D.kapat })[0]!);
      expect(back).toHaveBeenCalledOnce();
      expect(navigationMock.router.replace).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
