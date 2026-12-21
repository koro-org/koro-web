import { http, HttpResponse } from 'msw';

import type { AuthorDTO, DispatchDTO, PostManageDTO, SegmentDTO } from '@/lib/api/generated/model';

/**
 * Duyurular ve bildirimleri taklidi (WEB-196): şirkette ve kulüpte her durumdan bir gönderim. Planlanmış gönderim
 * iptal edilebilir (durumlu, bellek içi; kulübünki yalnız iptal testinde). Gönderimi olmayan bir duyuru da var.
 */
const PREFIX = '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e';

export const DISPATCH_COMPLETED_ID = `${PREFIX}8d01` as const;
export const DISPATCH_SCHEDULED_ID = `${PREFIX}8d02` as const;
export const DISPATCH_FAILED_ID = `${PREFIX}8d03` as const;
/** Go 404: eski bağlantı. */
export const DISPATCH_MISSING_ID = `${PREFIX}8dff` as const;
export const DISPATCH_POSTS = {
  [DISPATCH_COMPLETED_ID]: {
    postId: `${PREFIX}8c01` as const,
    title: 'Yaz stajı programına başvurular açıldı',
  },
  [DISPATCH_SCHEDULED_ID]: {
    postId: `${PREFIX}8c02` as const,
    title: 'Kariyer gününde standımıza bekleriz',
  },
  [DISPATCH_FAILED_ID]: { postId: `${PREFIX}8c03` as const, title: 'Uzun dönem staj ilanı' },
} as const;
const SEGMENT_ID = `${PREFIX}8e01` as const;
const PLAIN_POST = { postId: `${PREFIX}8c04` as const, title: 'Ofisimizi tanıtan yazı yayında' };
const AT = '2026-12-18T09:30:00Z';

const base = { post_id: '', channels: ['push', 'email'], commercial: true, created_at: AT };
const none = { eligible_count: null, consented_count: null, sent_count: null };
const DISPATCHES: Record<string, Omit<DispatchDTO, 'dispatch_id'>> = {
  [DISPATCH_COMPLETED_ID]: {
    ...base,
    status: 'completed',
    segment_id: SEGMENT_ID,
    started_at: '2026-12-18T10:00:00Z',
    completed_at: '2026-12-18T10:04:00Z',
    eligible_count: 1200,
    consented_count: 800,
    sent_count: 750,
  },
  [DISPATCH_SCHEDULED_ID]: { ...base, ...none, status: 'scheduled', segment_id: SEGMENT_ID },
  [DISPATCH_FAILED_ID]: {
    ...base,
    ...none,
    status: 'failed',
    started_at: '2026-12-18T10:00:00Z',
    completed_at: '2026-12-18T10:01:00Z',
    failure_reason: 'outreach.audience_too_small',
  },
};

export function dispatchHandlers(orgs: readonly Omit<AuthorDTO, 'verified'>[]) {
  return orgs.flatMap((org) => {
    const cancelled = new Set<string>();
    const dispatch = (dispatchId: string): DispatchDTO | undefined => {
      const found = DISPATCHES[dispatchId];
      if (!found) return undefined;
      return {
        ...found,
        dispatch_id: dispatchId,
        post_id: DISPATCH_POSTS[dispatchId as keyof typeof DISPATCH_POSTS].postId,
        ...(cancelled.has(dispatchId) ? { status: 'cancelled' as const } : {}),
      };
    };
    const post = (postId: string, title: string, dispatchId?: string): PostManageDTO => ({
      post_id: postId,
      title,
      kind: 'text',
      status: 'published',
      audience_kind: dispatchId ? 'segment' : 'public',
      ...(dispatchId ? { dispatch_id: dispatchId, audience_size_estimate: 1200 } : {}),
      author: { ...org, verified: true },
      commercial_flag: Boolean(dispatchId),
      commercial_label: Boolean(dispatchId),
      like_count: 12,
      save_count: 4,
      media: [],
      created_at: AT,
      updated_at: AT,
      published_at: AT,
    });
    const posts = [
      ...Object.entries(DISPATCH_POSTS).map(([d, p]) => post(p.postId, p.title, d)),
      post(PLAIN_POST.postId, PLAIN_POST.title),
    ];
    const root = `*/api/v1/orgs/${org.org_id}`;
    const missing = () =>
      HttpResponse.json(
        { type: 'about:blank', title: 'not found', status: 404, code: 'not_found' },
        { status: 404, headers: { 'content-type': 'application/problem+json' } },
      );
    return [
      http.get(`${root}/posts`, ({ request }) => {
        const query = new URL(request.url).searchParams;
        // Türle istenen liste (fırsat çağrıları) üretilmiş yanıtta kalır.
        if (query.has('kind')) return undefined;
        const status = query.getAll('status');
        return HttpResponse.json({
          items: posts.filter((p) => status.length === 0 || status.includes(p.status)),
        });
      }),
      ...posts.map((p) =>
        http.get(`${root}/posts/${p.post_id}`, () =>
          HttpResponse.json(p, { headers: { etag: '"1"' } }),
        ),
      ),
      http.get(`${root}/dispatches`, () =>
        HttpResponse.json({ items: Object.keys(DISPATCHES).map((d) => dispatch(d)) }),
      ),
      http.get(`${root}/dispatches/:dispatchId`, ({ params }) => {
        const found = dispatch(String(params.dispatchId));
        return found ? HttpResponse.json(found) : missing();
      }),
      http.post(`${root}/dispatches/:dispatchId/cancel`, ({ params }) => {
        cancelled.add(String(params.dispatchId));
        return HttpResponse.json(dispatch(String(params.dispatchId)));
      }),
      http.get(`${root}/segments/${SEGMENT_ID}`, () =>
        HttpResponse.json({
          segment_id: SEGMENT_ID,
          name: 'Bilgisayar mühendisliği, 3. ve 4. sınıf',
          definition: {},
          dimensions: 2,
          count: { count: 1200, below_threshold: false },
          created_at: AT,
          updated_at: AT,
        } satisfies SegmentDTO),
      ),
    ];
  });
}
