// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getCompleteUploadMockHandler,
  getCreateUploadMockHandler,
  getDeleteMyFileMockHandler,
} from '@/lib/api/generated/endpoints/files/files.msw';
import { getListEventsMockHandler } from '@/lib/api/generated/endpoints/events/events.msw';
import {
  getCreatePostMockHandler,
  getCreatePostResponseMock,
  getGetPostResponseMock,
  getUpdatePostMockHandler,
  getUpdatePostResponseMock,
} from '@/lib/api/generated/endpoints/feed/feed.msw';
import type { EventCardDTO, PostDTO } from '@/lib/api/generated/model';
import { ensureWebCrypto, UPLOAD_URL } from '@/test/files';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { CreatePostForm, EditPostForm } from './post-form';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0190a000-0000-7000-8000-00000000c001';
const POST = '0190a000-0000-7000-8000-00000000p001';

beforeAll(ensureWebCrypto);
beforeEach(() => {
  navigationMock.router.push.mockClear();
  navigationMock.router.refresh.mockClear();
});

const png = (name: string) => new File(['\x89PNG test'], name, { type: 'image/png' });

/** Her yüklemeye ayrı kimlik veren dosya uçları; silinenler kaydedilir. */
function uploads() {
  let n = 0;
  const deleted: string[] = [];
  return {
    deleted,
    handlers: [
      getCreateUploadMockHandler(() => {
        n += 1;
        return {
          file_id: `file-${n}`,
          upload_url: UPLOAD_URL,
          upload_headers: { 'Content-Type': 'image/png' },
          expires_at: '2026-10-26T10:10:00Z',
        };
      }),
      http.put(UPLOAD_URL.split('?')[0]!, () => new HttpResponse(null, { status: 200 })),
      getCompleteUploadMockHandler((info) => ({
        file_id: String(info.params.fileId),
        status: 'active',
        scan_status: 'pending',
      })),
      getDeleteMyFileMockHandler((info) => {
        deleted.push(String(info.params.fileId));
      }),
    ],
  };
}

describe('gönderi oluşturma', () => {
  it('metin gönderisi: taslak gövdesi, Idempotency-Key, listeye dönüş', async () => {
    const created = recorder();
    const keys: (string | null)[] = [];
    server.use(
      getCreatePostMockHandler(async (info) => {
        await created.record(info);
        keys.push(info.request.headers.get('idempotency-key'));
        return { ...getCreatePostResponseMock(), post_id: POST };
      }),
    );
    renderWithProviders(<CreatePostForm orgId={ORG} kind="club" events={[]} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Başlık'), 'Tanışma');
    await user.type(screen.getByLabelText('Gönderi metni'), 'Herkes davetli');
    await user.click(screen.getByRole('radio', { name: 'Takipçiler ve üyeler' }));
    await user.click(screen.getByRole('button', { name: 'Taslağı kaydet' }));
    await waitFor(() =>
      expect(navigationMock.router.push).toHaveBeenCalledWith(`/kulup/${ORG}/duyurular`),
    );
    expect(created.bodies).toEqual([
      {
        kind: 'text',
        title: 'Tanışma',
        audience_kind: 'followers',
        body_json: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Herkes davetli' }] }],
        },
      },
    ]);
    expect(keys[0]).toBeTruthy();
  });

  it('görsel gönderisi: görseller sırayla yüklenir; kayıt reddedilirse yüklenenler silinir ve hata çevrilir', async () => {
    const files = uploads();
    const bodies: unknown[] = [];
    server.use(
      ...files.handlers,
      http.post('*/api/v1/orgs/:orgId/posts', async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json(
          {
            type: 'urn:koro:problem:feed.posting_suspended',
            title: 'x',
            status: 403,
            code: 'feed.posting_suspended',
          },
          { status: 403, headers: { 'Content-Type': 'application/problem+json' } },
        );
      }),
    );
    renderWithProviders(<CreatePostForm orgId={ORG} kind="club" events={[]} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('radio', { name: 'Görsel' }));
    await user.upload(screen.getByLabelText('1. görsel'), png('afis.png'));
    await user.type(screen.getByLabelText('1. görselin açıklaması'), 'Afiş');
    await user.click(screen.getByRole('button', { name: 'Görsel ekle' }));
    await user.upload(screen.getByLabelText('2. görsel'), png('salon.png'));
    await user.click(screen.getByRole('button', { name: 'Taslağı kaydet' }));
    expect(await screen.findByText(/gönderi paylaşması şu anda durduruldu/)).toBeTruthy();
    expect(bodies).toEqual([
      {
        kind: 'image',
        audience_kind: 'public',
        media: [{ file_id: 'file-1', alt_text: 'Afiş' }, { file_id: 'file-2' }],
      },
    ]);
    expect(files.deleted.sort()).toEqual(['file-1', 'file-2']);
    expect(navigationMock.router.push).not.toHaveBeenCalled();
  });

  it('etkinlik paylaşımı: kulübün etkinliği düzenleyeniyle listelenir ve seçilir', async () => {
    const created = recorder();
    server.use(
      getCreatePostMockHandler(async (info) => {
        await created.record(info);
        return getCreatePostResponseMock();
      }),
    );
    const EVENT = '0190a000-0000-7000-8000-00000000e001';
    renderWithProviders(
      <CreatePostForm
        orgId={ORG}
        kind="club"
        events={[{ value: EVENT, title: 'Tanışma', org: 'Satranç Kulübü' }]}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('radio', { name: 'Etkinlik paylaşımı' }));
    expect(screen.getByRole('option', { name: 'Tanışma · Satranç Kulübü' })).toBeTruthy();
    await user.selectOptions(screen.getByLabelText('Paylaşılacak etkinlik'), EVENT);
    expect(screen.getByText('Seçilen etkinlik: Tanışma · düzenleyen: Satranç Kulübü')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Taslağı kaydet' }));
    await waitFor(() => expect(created.bodies).toHaveLength(1));
    expect(created.bodies[0]).toEqual({
      kind: 'event_share',
      event_id: EVENT,
      audience_kind: 'public',
    });
  });

  it('Q-24: başka kuruluşun public etkinliği aranıp seçilir; Enter gönderiyi göndermez', async () => {
    const created = recorder();
    const searches: URL[] = [];
    const OTHER = '0190a000-0000-7000-8000-00000000e002';
    const card = (over: Partial<EventCardDTO>): EventCardDTO => ({
      category: 'talk',
      display_timezone: 'Europe/Istanbul',
      ends_at: '2026-11-20T18:00:00Z',
      event_id: OTHER,
      format: 'in_person',
      org: { kind: 'club', name: 'Robotik Kulübü', org_id: 'org-2', slug: 'robotik' },
      registration_mode: 'auto',
      requires_registration: false,
      shareable_by_others: true,
      slug: 'robot-gunu',
      targetable: true,
      starts_at: '2026-11-20T15:00:00Z',
      status: 'published',
      title: 'Robot Günü',
      visibility: 'public',
      ...over,
    });
    server.use(
      getListEventsMockHandler(({ request }) => {
        searches.push(new URL(request.url));
        return {
          items: [
            card({}),
            // Oturumlu liste üyelere açık etkinliği de döndürebilir: paylaşılamaz, listelenmez.
            card({ event_id: 'members-only', title: 'Üyelere özel', visibility: 'members' }),
            // BE-133: hassas kulübün/kategorinin etkinliği başkasınca paylaşılamaz: görünür, seçilemez.
            card({ event_id: 'sensitive', title: 'Destek Buluşması', shareable_by_others: false }),
            // Kulübün kendi etkinliğine bayrak uygulanmaz.
            card({
              event_id: 'own-sensitive',
              title: 'Kendi Buluşmamız',
              shareable_by_others: false,
              org: { kind: 'club', name: 'Bizim Kulüp', org_id: ORG, slug: 'bizim' },
            }),
          ],
        };
      }),
      getCreatePostMockHandler(async (info) => {
        await created.record(info);
        return getCreatePostResponseMock();
      }),
    );
    renderWithProviders(<CreatePostForm orgId={ORG} kind="club" events={[]} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('radio', { name: 'Etkinlik paylaşımı' }));
    expect(screen.getByText(/Kulübün yayımlanmış ve herkese açık bir etkinliği yok/)).toBeTruthy();
    await user.type(screen.getByLabelText('Etkinlik ara'), 'r');
    await user.keyboard('{Enter}');
    expect(screen.getAllByText('Bu değer çok kısa.').length).toBeGreaterThan(0);
    expect(searches).toHaveLength(0);
    await user.type(screen.getByLabelText('Etkinlik ara'), 'obot{Enter}');
    const pick = await screen.findByRole('button', {
      name: 'Robot Günü (Robotik Kulübü) etkinliğini seç',
    });
    expect(searches).toHaveLength(1);
    expect(searches[0]!.searchParams.get('q')).toBe('robot');
    expect(created.bodies).toHaveLength(0);
    expect(screen.queryByText(/Üyelere özel/)).toBeNull();
    const sensitive = screen.getByText(/Destek Buluşması/).closest('li')!;
    expect(within(sensitive).queryByRole('button')).toBeNull();
    expect(
      within(sensitive).getByText('Bu etkinlik başka kuruluşlarca paylaşılamaz.'),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Kendi Buluşmamız (Bizim Kulüp) etkinliğini seç' }),
    ).toBeTruthy();
    await user.click(pick);
    const select = screen.getByLabelText('Paylaşılacak etkinlik') as HTMLSelectElement;
    await waitFor(() => expect(select.value).toBe(OTHER));
    expect(screen.getByRole('option', { name: 'Robot Günü · Robotik Kulübü' })).toBeTruthy();
    expect(
      screen.getByText('Seçilen etkinlik: Robot Günü · düzenleyen: Robotik Kulübü'),
    ).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Taslağı kaydet' }));
    await waitFor(() => expect(created.bodies).toHaveLength(1));
    expect(created.bodies[0]).toEqual({
      kind: 'event_share',
      event_id: OTHER,
      audience_kind: 'public',
    });
  });
});

describe('gönderi düzenleme', () => {
  const post: PostDTO = {
    ...getGetPostResponseMock(),
    post_id: POST,
    kind: 'text',
    title: 'Eski başlık',
    body_json: {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A' }] }],
    },
    media: [],
    event: undefined,
    opportunity: undefined,
  };

  it('yalnız değişen alan If-Match ile gider; 412 → güncel hâlini yükle', async () => {
    const ifMatch: (string | null)[] = [];
    const bodies: unknown[] = [];
    server.use(
      getUpdatePostMockHandler(async (info) => {
        ifMatch.push(info.request.headers.get('if-match'));
        bodies.push(await info.request.json());
        return getUpdatePostResponseMock();
      }),
    );
    const { unmount } = renderWithProviders(
      <EditPostForm orgId={ORG} kind="club" post={post} etag={'"v1"'} events={[]} />,
    );
    const user = userEvent.setup();
    const title = screen.getByLabelText('Başlık');
    await user.clear(title);
    await user.type(title, 'Yeni başlık');
    await user.click(screen.getByRole('button', { name: 'Değişiklikleri kaydet' }));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(ifMatch).toEqual(['"v1"']);
    expect(bodies).toEqual([{ title: 'Yeni başlık' }]);
    unmount();

    server.use(
      problem('patch', '/api/v1/posts/:postId', { status: 412, code: 'precondition_failed' }),
    );
    renderWithProviders(
      <EditPostForm orgId={ORG} kind="club" post={post} etag={'"v1"'} events={[]} />,
    );
    await user.type(screen.getByLabelText('Gönderi metni'), 'B');
    await user.click(screen.getByRole('button', { name: 'Değişiklikleri kaydet' }));
    expect(await screen.findByText(/başka biri tarafından güncellendi/)).toBeTruthy();
  });
});
