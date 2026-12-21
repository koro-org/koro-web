// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { toast } from '@/components/ui/toast';
import {
  getCreatePostMockHandler,
  getCreatePostResponseMock,
  getCreateTargetedPostMockHandler,
  getCreateTargetedPostResponseMock,
  getPublishPostMockHandler,
} from '@/lib/api/generated/endpoints/feed/feed.msw';
import {
  getCompleteUploadMockHandler,
  getCreateUploadMockHandler,
  getDeleteMyFileMockHandler,
} from '@/lib/api/generated/endpoints/files/files.msw';
import tr from '@/messages/tr.json';
import { ensureWebCrypto, UPLOAD_URL } from '@/test/files';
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

beforeAll(ensureWebCrypto);
beforeEach(() => navigationMock.router.push.mockClear());

/** Yanıt geldi ve işlendi: düğme "Gönderiliyor…"dan döndü, hata özeti görünür (önceki denemenin uyarısı sayılmaz). */
async function answered() {
  await screen.findByRole('button', { name: /^Yayımla/ });
  await screen.findByRole('alert');
}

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
    expect(screen.getByText(/hedefli duyuru hakkından düşmez/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Devam et: Bildirim' }));
    expect(screen.getByText('Bildirim yalnız hedefli duyurularda gönderilir.')).toBeTruthy();
    expect(screen.getByLabelText('Anlık bildirim').matches(':disabled')).toBe(true);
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
    expect(screen.getByText(/Kalan hedefli duyuru hakkın: 1/)).toBeTruthy();
    await user.click(next);
    await user.click(screen.getByLabelText('Anlık bildirim'));
    expect(screen.getByText(/Kalan hedefli bildirim hakkın: 2/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Yayımla · 1 hak kullanılır' }));
    await vi.waitFor(() => expect(navigationMock.router.push).toHaveBeenCalled());
    expect(bodies[0]).toMatchObject({
      kind: 'text',
      audience: { segment_id: 'seg-1' },
      dispatch: { channels: ['push'] },
      publish: true,
    });
    expect(success).toHaveBeenCalledWith(expect.stringMatching(/Koro ekibinin onayına gönderildi/));
  });

  it.each(['public', 'targeted'] as const)(
    'görselli duyuru (%s): yanıt kaybolup yeniden denenince aynı dosyalar ve aynı anahtar; içerik değişince yenisi (WEB-136)',
    async (reach) => {
      let files = 0;
      const deleted: string[] = [];
      const sent: { key: string | null; media: unknown }[] = [];
      // Go'nun yaptığı gibi: istek işlenir, yanıt yolda kaybolur.
      let lose = 2;
      const create = async ({ request }: { request: Request }) => {
        const body = (await request.clone().json()) as {
          media: unknown;
          post?: { media: unknown };
        };
        sent.push({
          key: request.headers.get('Idempotency-Key'),
          media: body.media ?? body.post?.media,
        });
        return lose-- > 0
          ? HttpResponse.error()
          : HttpResponse.json({ post_id: POST, status: 'published' }, { status: 201 });
      };
      server.use(
        http.put(UPLOAD_URL.split('?')[0]!, () => new HttpResponse(null, { status: 200 })),
        getCreateUploadMockHandler(() => ({
          file_id: `gorsel-${++files}`,
          upload_url: UPLOAD_URL,
          upload_headers: {},
          expires_at: '2026-10-25T10:10:00Z',
        })),
        getCompleteUploadMockHandler(({ params }) => ({
          file_id: String(params.fileId),
          status: 'active',
          scan_status: 'clean',
        })),
        getDeleteMyFileMockHandler(({ params }) => void deleted.push(String(params.fileId))),
        http.post('*/api/v1/orgs/:orgId/posts', create),
        http.post('*/api/v1/orgs/:orgId/targeted-posts', create),
      );
      render({ initialReach: reach });
      const user = userEvent.setup();
      await user.click(screen.getByRole('radio', { name: 'Görsel' }));
      await user.type(screen.getByLabelText('Başlık'), 'Yaz stajı');
      await user.upload(
        screen.getByLabelText(tr.postsManage.form.imageFile.replace('{n}', '1')),
        new File(['a'], 'afis.png', { type: 'image/png' }),
      );
      // İkinci yuvada aynı görsel: yeniden denemede kimlikler yer değiştirmez.
      await user.click(screen.getByRole('button', { name: 'Görsel ekle' }));
      await user.upload(
        screen.getByLabelText(tr.postsManage.form.imageFile.replace('{n}', '2')),
        new File(['a'], 'afis.png', { type: 'image/png' }),
      );
      await user.click(screen.getByRole('button', { name: 'Devam et: Kime?' }));
      if (reach === 'targeted')
        await user.selectOptions(screen.getByLabelText('Kayıtlı kitle'), 'seg-1');
      await user.click(screen.getByRole('button', { name: 'Devam et: Bildirim' }));
      const publish = screen.getByRole('button', { name: /^Yayımla/ });
      await user.click(publish);
      await answered();
      await user.click(publish);
      await answered();
      expect(sent).toHaveLength(2);
      expect(sent[0]!.media).toEqual([{ file_id: 'gorsel-1' }, { file_id: 'gorsel-2' }]);
      expect(sent[1]).toEqual(sent[0]);
      expect(files).toBe(2);
      expect(deleted).toEqual([]);

      // İçerik değişti (ilk adıma dönüp başlık düzeltildi): yeni yükleme, yeni anahtar.
      await user.click(screen.getByRole('button', { name: 'Geri' }));
      await user.click(screen.getByRole('button', { name: 'Geri' }));
      await user.type(screen.getByLabelText('Başlık'), ' 2');
      await user.click(screen.getByRole('button', { name: 'Devam et: Kime?' }));
      await user.click(screen.getByRole('button', { name: 'Devam et: Bildirim' }));
      await user.click(screen.getByRole('button', { name: /^Yayımla/ }));
      await vi.waitFor(() => expect(navigationMock.router.push).toHaveBeenCalled());
      expect(sent).toHaveLength(3);
      expect(sent[2]!.key).not.toBe(sent[0]!.key);
      expect(sent[2]!.media).toEqual([{ file_id: 'gorsel-3' }, { file_id: 'gorsel-4' }]);
    },
  );

  it('yanıt beklenirken geri dönülüp düzenlenemez; yanıttan sonra düzeltme yeni anahtarla gider (WEB-139)', async () => {
    const sent: { title: string; key: string | null }[] = [];
    const respond: ((response: Response) => void)[] = [];
    server.use(
      http.post('*/api/v1/orgs/:orgId/posts', async ({ request }) => {
        const { title } = (await request.clone().json()) as { title: string };
        sent.push({ title, key: request.headers.get('Idempotency-Key') });
        return new Promise<Response>((resolve) => respond.push(resolve));
      }),
    );
    render();
    const user = userEvent.setup();
    await user.click(screen.getByRole('radio', { name: 'Metin' }));
    await user.type(screen.getByLabelText('Başlık'), 'Yaz stajı');
    await user.click(screen.getByRole('button', { name: 'Devam et: Kime?' }));
    await user.click(screen.getByRole('button', { name: 'Devam et: Bildirim' }));
    const back = screen.getByRole('button', { name: 'Geri' });
    await user.click(screen.getByRole('button', { name: 'Yayımla' }));
    await vi.waitFor(() => expect(respond).toHaveLength(1));
    expect(back.closest('[inert]')).toBeTruthy();
    expect(screen.getByLabelText('Başlık').closest('[inert]')).toBeTruthy();

    respond[0]!(HttpResponse.error());
    await answered();
    expect(back.closest('[inert]')).toBeNull();
    await user.click(back);
    await user.click(screen.getByRole('button', { name: 'Geri' }));
    await user.type(screen.getByLabelText('Başlık'), ' 2');
    await user.click(screen.getByRole('button', { name: 'Devam et: Kime?' }));
    await user.click(screen.getByRole('button', { name: 'Devam et: Bildirim' }));
    await user.click(screen.getByRole('button', { name: 'Yayımla' }));
    await vi.waitFor(() => expect(respond).toHaveLength(2));
    expect(sent.map((s) => s.title)).toEqual(['Yaz stajı', 'Yaz stajı 2']);
    expect(sent[1]!.key).not.toBe(sent[0]!.key);
    respond[1]!(HttpResponse.json({ post_id: POST, status: 'published' }, { status: 201 }));
    await vi.waitFor(() => expect(navigationMock.router.push).toHaveBeenCalled());
  });

  it('adım değişince odak hemen şeride geçer, yazmaya başlayınca geri alınmaz (WEB-139)', async () => {
    // Geciken kare: yavaş makinede odak taşıma, alana tıklandıktan sonra çalışır ve yazılanı yutardı (CI'da başlık
    // değişmediği için üçüncü istek aynı anahtarla gitti).
    const frames: FrameRequestCallback[] = [];
    const raf = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((callback) => frames.push(callback));
    render();
    const user = userEvent.setup();
    await user.click(screen.getByRole('radio', { name: 'Metin' }));
    await user.type(screen.getByLabelText('Başlık'), 'Yaz stajı');
    const steps = screen.getByRole('list', { name: 'Duyuru adımları' });
    await user.click(screen.getByRole('button', { name: 'Devam et: Kime?' }));
    await vi.waitFor(() => expect(document.activeElement).toBe(steps));
    await user.click(screen.getByRole('button', { name: 'Geri' }));
    expect(document.activeElement).toBe(steps);

    const title = screen.getByLabelText<HTMLInputElement>('Başlık');
    title.addEventListener('click', () => frames.splice(0).forEach((frame) => frame(0)));
    await user.type(title, ' 2');
    expect(title.value).toBe('Yaz stajı 2');
    expect(document.activeElement).toBe(title);
    raf.mockRestore();
  });

  it('hak yok: "Hak satın al" (yöneticiye) ve Devam kapalı; recruiter’a yalnız not', async () => {
    const { unmount } = render({ initialReach: 'targeted', targetedPostRemaining: 0 });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Devam et: Kime?' }));
    expect(within(screen.getByRole('alert')).getByText('Hedefli duyuru hakkın yok.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Hak satın al' }).getAttribute('href')).toBe(
      `/sirket/${ORG}/teklifler`,
    );
    expect(
      screen.getByRole('button', { name: 'Devam et: Bildirim' }).getAttribute('aria-disabled'),
    ).toBe('true');
    unmount();
    render({ initialReach: 'targeted', targetedPostRemaining: 0, admin: false });
    await user.click(screen.getByRole('button', { name: 'Devam et: Kime?' }));
    expect(screen.getByText('Yalnız şirket yöneticileri hak satın alabilir.')).toBeTruthy();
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
