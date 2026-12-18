// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { toast } from '@/components/ui/toast';
import {
  getCreatePostMockHandler,
  getCreatePostResponseMock,
  getCreateTargetedPostMockHandler,
  getCreateTargetedPostResponseMock,
  getPublishPostMockHandler,
} from '@/lib/api/generated/endpoints/feed/feed.msw';
import { navigationMock } from '@/test/navigation-mock';
import { server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { CompanyCompose, type ComposeSegment } from './company-compose';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0190a000-0000-7000-8000-00000000c114';
const POST = '0190a000-0000-7000-8000-0000000000p1';

const SEGMENTS: ComposeSegment[] = [
  {
    value: 'seg-1',
    label: 'İTÜ · 3–4. sınıf',
    estimate: { key: 'approx', count: 1250 },
    countedAt: '2026-11-28T09:00:00Z',
    definition: { year: [3, 4] },
  },
  { value: 'seg-2', label: 'Küçük kitle', estimate: { key: 'belowThreshold' }, definition: {} },
];

const render = (props: Partial<Parameters<typeof CompanyCompose>[0]> = {}) =>
  renderWithProviders(
    <CompanyCompose
      orgId={ORG}
      events={[]}
      segments={SEGMENTS}
      initialReach="public"
      targetedPostRemaining={1}
      targetedDispatchRemaining={2}
      pendingReview={false}
      admin
      {...props}
    />,
  );

beforeEach(() => navigationMock.router.push.mockClear());

describe('CompanyCompose (Duyuru yaz: İçerik · Kime? · Bildirim; WEB-114)', () => {
  it('herkese açık: üç adım, tek istekte yayımla (BE-243); bildirim yalnız hedefli duyuruda', async () => {
    const bodies: unknown[] = [];
    const published: string[] = [];
    server.use(
      getCreatePostMockHandler(async ({ request }) => {
        bodies.push(await request.clone().json());
        return getCreatePostResponseMock({ post_id: POST, status: 'published' });
      }),
      getPublishPostMockHandler(({ params }) => {
        published.push(params.postId as string);
        return { post_id: POST, status: 'published' };
      }),
    );
    render();
    const user = userEvent.setup();
    const steps = screen.getByRole('list', { name: 'Duyuru adımları' });
    expect(within(steps).getByText('İçerik').closest('li')?.getAttribute('aria-current')).toBe(
      'step',
    );
    await user.click(screen.getByRole('radio', { name: 'Metin' }));
    await user.type(screen.getByLabelText('Başlık'), 'Yaz stajı');
    await user.click(screen.getByRole('button', { name: 'Devam et: Kime?' }));
    expect(screen.getByText(/hedefli gönderi hakkı kullanmaz/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Devam et: Bildirim' }));
    expect(screen.getByText('Bildirim yalnız hedefli duyurularda gönderilir.')).toBeTruthy();
    expect(screen.getByLabelText('Push bildirim').matches(':disabled')).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Yayımla' }));
    await vi.waitFor(() =>
      expect(navigationMock.router.push).toHaveBeenCalledWith(`/sirket/${ORG}/duyurular`),
    );
    expect(bodies).toEqual([
      {
        kind: 'text',
        title: 'Yaz stajı',
        commercial_flag: true,
        audience_kind: 'public',
        publish: true,
      },
    ]);
    expect(published).toEqual([]);
  });

  it('hedefli: kayıtlı kitlenin saklı tahmini, eşik altında Devam kapalı; bildirim kanallarıyla yayımlar', async () => {
    const bodies: unknown[] = [];
    const success = vi.spyOn(toast, 'success');
    server.use(
      getCreateTargetedPostMockHandler(async ({ request }) => {
        bodies.push(await request.clone().json());
        return getCreateTargetedPostResponseMock({
          post_id: POST,
          status: 'pending_review',
        } as never);
      }),
    );
    render({ initialReach: 'targeted' });
    const user = userEvent.setup();
    await user.click(screen.getByRole('radio', { name: 'Metin' }));
    await user.type(screen.getByRole('textbox', { name: 'Metin' }), 'Başvurular açık.');
    await user.click(screen.getByRole('button', { name: 'Devam et: Kime?' }));
    const segment = screen.getByLabelText('Kayıtlı kitle');
    await user.selectOptions(segment, 'seg-2');
    expect(screen.getAllByText('Çok küçük kitle').length).toBeGreaterThan(0);
    const next = screen.getByRole('button', { name: 'Devam et: Bildirim' });
    expect(next.getAttribute('aria-disabled')).toBe('true');
    await user.click(next);
    expect(screen.getByLabelText('Kayıtlı kitle')).toBeTruthy();
    await user.selectOptions(segment, 'seg-1');
    expect(screen.getByText('yaklaşık 1.250 öğrenci', { exact: false })).toBeTruthy();
    expect(screen.getByText(/Kalan hedefli gönderi hakkın: 1/)).toBeTruthy();
    await user.click(next);
    await user.click(screen.getByLabelText('Push bildirim'));
    expect(screen.getByText(/Kalan hedefli bildirim hakkın: 2/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Yayımla · 1 hak kullanılır' }));
    await vi.waitFor(() => expect(navigationMock.router.push).toHaveBeenCalled());
    expect(bodies[0]).toMatchObject({
      kind: 'text',
      audience: { segment_id: 'seg-1' },
      dispatch: { channels: ['push'] },
      publish: true,
    });
    expect(success).toHaveBeenCalledWith(expect.stringMatching(/moderatör onayına gönderildi/));
  });

  it('hak yok: "Hak satın al" (yöneticiye) ve Devam kapalı; recruiter’a yalnız not', async () => {
    const { unmount } = render({ initialReach: 'targeted', targetedPostRemaining: 0 });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Devam et: Kime?' }));
    expect(within(screen.getByRole('alert')).getByText('Hedefli gönderi hakkın yok.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Hak satın al' }).getAttribute('href')).toBe(
      `/sirket/${ORG}/teklifler`,
    );
    expect(
      screen.getByRole('button', { name: 'Devam et: Bildirim' }).getAttribute('aria-disabled'),
    ).toBe('true');
    unmount();
    render({ initialReach: 'targeted', targetedPostRemaining: 0, admin: false });
    await user.click(screen.getByRole('button', { name: 'Devam et: Kime?' }));
    expect(screen.getByText('Hak satın alma yöneticilere açık.')).toBeTruthy();
  });

  it('şirket incelemede: bant ve Yayımla kapalı (neden yazılı)', async () => {
    render({ pendingReview: true });
    const user = userEvent.setup();
    expect(screen.getByRole('note').textContent).toMatch(/onaylayana kadar/);
    await user.click(screen.getByRole('button', { name: 'Devam et: Kime?' }));
    await user.click(screen.getByRole('button', { name: 'Devam et: Bildirim' }));
    const publish = screen.getByRole('button', { name: 'Yayımla' });
    expect(publish.getAttribute('aria-disabled')).toBe('true');
    expect(publish.getAttribute('type')).toBe('button');
  });
});
