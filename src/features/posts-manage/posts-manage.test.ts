import { describe, expect, it } from 'vitest';

import { getGetPostResponseMock } from '@/lib/api/generated/endpoints/feed/feed.msw';

import {
  APPLY_VIAS,
  canShareEvent,
  createPostBody,
  isShareableEvent,
  mediaBody,
  mergeEventOptions,
  newPostDefaults,
  newTargetedPostDefaults,
  postDefaults,
  postFormSchema,
  postPatchBody,
  targetedPostBody,
  targetedPostFormSchema,
  toEventOption,
  toEventRefOption,
} from './post-form-model';
import { postActions, toPostRow } from './post-status';

const ORG = '0190a000-0000-7000-8000-00000000c001';
const EVENT = '0190a000-0000-7000-8000-00000000e001';
const SEGMENT = '0190a000-0000-7000-8000-00000000b001';

const parse = (input: object) => postFormSchema.parse({ ...newPostDefaults('club'), ...input });

describe('gönderi gövdesi', () => {
  it('metin gönderisi: düz metin Tiptap’e, boş başlık gönderilmez, kitle seçilen', () => {
    const values = parse({ body_json: 'Merhaba\n\nİkinci paragraf', audience_kind: 'followers' });
    expect(createPostBody(values)).toEqual({
      kind: 'text',
      audience_kind: 'followers',
      body_json: {
        type: 'doc',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'Merhaba' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'İkinci paragraf' }] },
        ],
      },
    });
  });

  it('yalnız seçili türün alanları gider: etkinlik paylaşımı etkinliği, fırsat fırsatı taşır', () => {
    const share = parse({ kind: 'event_share', event_id: EVENT, title: 'Gel' });
    expect(createPostBody(share)).toEqual({
      kind: 'event_share',
      title: 'Gel',
      event_id: EVENT,
      audience_kind: 'public',
    });
    const call = parse({
      kind: 'opportunity_call',
      body_json: 'Gönüllü arıyoruz',
      event_id: EVENT,
      commercial_flag: true,
      opportunity: {
        type: 'volunteer',
        apply_via: 'external_url',
        external_url: 'https://form.example/x',
        city: '',
        deadline: '2026-11-30',
        work_mode: '',
        eligible_years: ['3', '1'],
      },
    });
    const body = createPostBody(call);
    expect(body.event_id).toBeUndefined();
    expect(body.commercial_flag).toBe(true);
    expect(body.opportunity).toEqual({
      type: 'volunteer',
      apply_via: 'external_url',
      external_url: 'https://form.example/x',
      deadline: '2026-11-30',
      eligible_years: [3, 1],
    });
  });

  it('görseller: yüklenen kimlikler sırayla, alternatif metin varsa', () => {
    const values = parse({ kind: 'image' });
    const media = mediaBody([{ alt_text: 'Afiş' }, { alt_text: '' }], ['f1', 'f2']);
    expect(media).toEqual([{ file_id: 'f1', alt_text: 'Afiş' }, { file_id: 'f2' }]);
    expect(createPostBody(values, media).media).toEqual(media);
    expect(createPostBody(parse({ kind: 'text', body_json: 'x' }), media).media).toBeUndefined();
  });

  it('kulüpte başvuru yolu yalnız dış bağlantı (contact_request şirketin)', () => {
    expect(APPLY_VIAS.club).toEqual(['external_url']);
    expect(APPLY_VIAS.company).toContain('contact_request');
  });
});

describe('hedefli gönderi', () => {
  const values = (input: object) =>
    targetedPostFormSchema.parse({
      ...newTargetedPostDefaults('club'),
      body_json: 'Toplantı',
      ...input,
    });

  it('kitle: sayfanın tanımı ya da segment; bildirim seçildiyse kanallar', () => {
    const def = { club: [ORG] };
    expect(targetedPostBody(values({}), def)).toMatchObject({
      kind: 'text',
      audience: { definition: def },
    });
    expect(targetedPostBody(values({}), def).dispatch).toBeUndefined();
    const withSegment = targetedPostBody(
      values({
        audience_source: 'segment',
        segment_id: SEGMENT,
        notify: true,
        dispatch: { channels: ['push', 'in_app'] },
      }),
      def,
    );
    expect(withSegment.audience).toEqual({ segment_id: SEGMENT });
    expect(withSegment.dispatch).toEqual({ channels: ['push', 'in_app'] });
  });

  it('sponsorlu gönderinin bildiriminde uygulama içi kanal düşer', () => {
    const body = targetedPostBody(
      values({ commercial_flag: true, notify: true, dispatch: { channels: ['in_app', 'email'] } }),
      { club: [ORG] },
    );
    expect(body.dispatch).toEqual({ channels: ['email'] });
  });

  it('bildirim kanal ister, segment seçimi segment ister', () => {
    const result = targetedPostFormSchema.safeParse({
      ...newTargetedPostDefaults('club'),
      notify: true,
      audience_source: 'segment',
    });
    expect(result.success).toBe(false);
    const paths = result.error?.issues.map((i) => i.path.join('.'));
    expect(paths).toEqual(expect.arrayContaining(['segment_id', 'dispatch.channels']));
  });
});

describe('gönderi düzenlemesi', () => {
  const post = {
    ...getGetPostResponseMock(),
    kind: 'text' as const,
    title: 'Eski',
    body_json: {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A' }] }],
    },
    event: undefined,
    opportunity: undefined,
    commercial_label: false,
  };

  it('mevcut gönderi forma; düz metin gövde düz', () => {
    const { values, plainBody } = postDefaults(post, 'club');
    expect(plainBody).toBe(true);
    expect(values).toMatchObject({ kind: 'text', title: 'Eski', body_json: 'A' });
  });

  it('yalnız değişenler; boşaltılan başlık clear’a', () => {
    const values = postFormSchema.parse({
      ...postDefaults(post, 'club').values,
      title: '',
      body_json: 'B',
    });
    expect(postPatchBody(values, { title: true, body_json: true })).toEqual({
      body_json: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'B' }] }],
      },
      clear: ['title'],
    });
    expect(postPatchBody(values, {})).toEqual({});
  });

  it('görsel gönderisinde yeni görseller hepsinin yerine geçer; fırsatın iç alanı değişince fırsat tümüyle', () => {
    const image = postFormSchema.parse({ ...postDefaults(post, 'club').values, kind: 'image' });
    expect(postPatchBody(image, {}, [{ file_id: 'f9' }])).toEqual({ media: [{ file_id: 'f9' }] });
    const call = postFormSchema.parse({
      ...postDefaults(post, 'club').values,
      kind: 'opportunity_call',
      opportunity: {
        type: 'project',
        apply_via: 'external_url',
        external_url: '',
        city: 'İzmir',
        deadline: '',
        work_mode: 'remote',
        eligible_years: [],
      },
    });
    expect(postPatchBody(call, { opportunity: { city: true } })).toEqual({
      opportunity: {
        type: 'project',
        apply_via: 'external_url',
        city: 'İzmir',
        work_mode: 'remote',
      },
    });
  });
});

describe('durum eylemleri (ipucu)', () => {
  it('taslak yayımlanır ve silinir; yayımlanmış kaldırılır; kaldırılan yalnız durum', () => {
    expect(postActions({ status: 'draft', audience_kind: 'public' })).toEqual({
      edit: true,
      publish: true,
      remove: 'delete',
      dispatch: false,
    });
    expect(postActions({ status: 'published', audience_kind: 'segment' })).toEqual({
      edit: true,
      publish: false,
      remove: 'remove',
      dispatch: true,
    });
    expect(postActions({ status: 'removed', audience_kind: 'segment' })).toEqual({
      edit: false,
      publish: false,
      remove: undefined,
      dispatch: false,
    });
    expect(postActions({ status: 'hidden', audience_kind: 'public' }).remove).toBe('remove');
    // Dağıtımı olan hedefli gönderide yeni dağıtım yok (BE-127 `dispatch_id`; bağlantı gösterilir).
    expect(
      postActions({ status: 'published', audience_kind: 'segment', dispatch_id: SEGMENT }).dispatch,
    ).toBe(false);
  });

  it('satır eylemine yalnız eylem alanları gider', () => {
    const row = toPostRow({
      post_id: 'p1',
      status: 'published',
      audience_kind: 'segment',
      commercial_flag: false,
      title: 'Başlık',
      dispatch_id: SEGMENT,
      body_json: { type: 'doc' },
    } as Parameters<typeof toPostRow>[0]);
    expect(row).toEqual({
      post_id: 'p1',
      status: 'published',
      audience_kind: 'segment',
      commercial_flag: false,
      title: 'Başlık',
      dispatch_id: SEGMENT,
    });
  });
});

describe('iletişim yolları', () => {
  it('kimlikler yolda; Türkçe bölüm adları', async () => {
    const { orgPanelPaths } = await import('@/lib/routes');
    const p = orgPanelPaths('club', ORG);
    expect(p.posts).toBe(`/kulup/${ORG}/duyurular`);
    expect(p.newTargetedPost).toBe(`/kulup/${ORG}/duyurular/hedefli`);
    expect(p.post('x')).toBe(`/kulup/${ORG}/duyurular/x`);
    expect(p.dispatch('d')).toBe(`/kulup/${ORG}/duyurular/gonderimler/d`);
    expect(p.segment('s')).toBe(`/kulup/${ORG}/duyurular/kitleler/s`);
    expect(p.audit).toBe(`/kulup/${ORG}/denetim`);
  });
});

describe('etkinlik paylaşımı seçenekleri (Q-24)', () => {
  it('yalnız yayımlanmış ve herkese açık etkinlik paylaşılabilir', () => {
    expect(isShareableEvent({ status: 'published', visibility: 'public' })).toBe(true);
    expect(isShareableEvent({ status: 'published', visibility: 'members' })).toBe(false);
    expect(isShareableEvent({ status: 'published', visibility: 'university' })).toBe(false);
    expect(isShareableEvent({ status: 'draft', visibility: 'public' })).toBe(false);
    expect(isShareableEvent({ status: 'cancelled', visibility: 'public' })).toBe(false);
  });

  it('seçenek düzenleyen kuruluşun adını taşır', () => {
    expect(
      toEventOption({
        event_id: EVENT,
        title: 'Robot Günü',
        org: { kind: 'club', name: 'Robotik Kulübü', org_id: ORG, slug: 'robotik' },
      }),
    ).toEqual({ value: EVENT, title: 'Robot Günü', org: 'Robotik Kulübü' });
  });

  it('BE-133: başka kuruluşun etkinliği Go’nun shareable_by_others bayrağıyla; kendi etkinliğine bayrak uygulanmaz', () => {
    const OTHER_ORG = '0190a000-0000-7000-8000-00000000c0ff';
    const event = (org_id: string, shareable_by_others: boolean) => ({
      status: 'published' as const,
      visibility: 'public' as const,
      shareable_by_others,
      org: { kind: 'club' as const, name: 'X', org_id, slug: 'x' },
    });
    expect(canShareEvent(event(OTHER_ORG, true), ORG)).toBe(true);
    expect(canShareEvent(event(OTHER_ORG, false), ORG)).toBe(false);
    expect(canShareEvent(event(ORG, false), ORG)).toBe(true);
    // Yayımlanmamış ya da herkese açık olmayan hiç paylaşılamaz (kendi etkinliği de).
    expect(canShareEvent({ ...event(ORG, true), status: 'draft' }, ORG)).toBe(false);
    expect(canShareEvent({ ...event(OTHER_ORG, true), visibility: 'members' }, ORG)).toBe(false);
  });

  it('BE-133: gönderiye bağlı etkinliğin düzenleyeni özetin org’undan (ek okuma yok); org yoksa yalnız başlık', () => {
    const org = { kind: 'club' as const, name: 'Robotik Kulübü', org_id: ORG, slug: 'robotik' };
    expect(toEventRefOption({ event_id: EVENT, title: 'Robot Günü', org })).toEqual({
      value: EVENT,
      title: 'Robot Günü',
      org: 'Robotik Kulübü',
    });
    expect(toEventRefOption({ event_id: EVENT, title: 'Robot Günü' })).toEqual({
      value: EVENT,
      title: 'Robot Günü',
    });
  });

  it('aramadan seçilenler listeye eklenir; aynı etkinlik bir kez, sayfanınki önce', () => {
    const own = { value: EVENT, title: 'Tanışma', org: 'Satranç' };
    const other = { value: 'e2', title: 'Robot Günü', org: 'Robotik' };
    expect(mergeEventOptions([own], [other, { ...own, title: 'kopya' }, other])).toEqual([
      own,
      other,
    ]);
  });
});
