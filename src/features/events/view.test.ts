import { describe, expect, it } from 'vitest';

import { getListEventsResponseMock } from '@/lib/api/generated/endpoints/events/events.msw';
import { EVENT_ID, publicEvent } from '@/test/fixtures/public';

import { eventDescription, eventJsonLd } from './seo';
import { offersRegistration, toEventCards, toEventView } from './view';

describe('toEventView (izin listesi)', () => {
  it('kişisel ve yöneticiye özel alanlar görünüme hiç girmez', () => {
    const view = toEventView(
      publicEvent({
        my_registration: {
          registration_id: '0192f0a4-0000-7000-8000-000000000001',
          status: 'confirmed',
        },
        online_url: 'https://meet.example/secret',
        cover_file_id: 'file-1',
        cover_url: 'https://s3.example/signed?X-Amz-Signature=abc',
        is_sensitive_category: true,
        confirmed_count: 3,
      }),
    )!;
    const json = JSON.stringify(view);
    for (const leak of ['registration_id', 'meet.example', 'file-1', 'X-Amz', 'confirmed']) {
      expect(json).not.toContain(leak);
    }
    expect(Object.keys(view)).not.toEqual(
      expect.arrayContaining(['myRegistration', 'onlineUrl', 'coverUrl', 'confirmedCount']),
    );
    expect(view).toMatchObject({
      eventId: EVENT_ID,
      slug: 'go-atolyesi',
      organizer: { kind: 'club', name: 'ODTÜ Robotik', slug: 'odtu-robotik' },
    });
  });

  it('kapak yalnız kalıcı public adres (BE-120); JSON-LD görseli', () => {
    const cover = 'https://media.koro.example/koro-public/event-cover/ef56.webp';
    const dto = publicEvent({
      cover_public_url: cover,
      cover_url: 'https://s3.example/signed?X-Amz-Signature=abc',
    });
    const view = toEventView(dto, 'https://media.koro.example')!;
    expect(view.coverUrl).toBe(cover);
    expect(JSON.stringify(view)).not.toContain('X-Amz');
    expect(eventJsonLd(view, 'https://koro.example/etkinlikler/x')).toMatchObject({
      image: [cover],
    });
    expect(toEventView(dto)!.coverUrl).toBeUndefined();
    expect(
      toEventView(publicEvent({ cover_public_url: undefined }), 'https://media.koro.example'),
    ).not.toHaveProperty('coverUrl');
  });

  it.each([
    { visibility: 'university' as const },
    { visibility: 'members' as const },
    { status: 'draft' as const },
  ])('public olmayan etkinlik → null (%o)', (over) => {
    expect(toEventView(publicEvent(over))).toBeNull();
  });

  it('iptal gerekçesi yalnız iptal edilmiş etkinlikte', () => {
    expect(toEventView(publicEvent({ cancel_reason: 'x' }))!.cancelReason).toBeUndefined();
    expect(
      toEventView(publicEvent({ status: 'cancelled', cancel_reason: 'Hava' }))!.cancelReason,
    ).toBe('Hava');
  });

  it('kayıt bağlantısı: yayımlı ve kayıt isteyen etkinlik', () => {
    expect(offersRegistration(toEventView(publicEvent())!)).toBe(true);
    expect(offersRegistration(toEventView(publicEvent({ status: 'cancelled' }))!)).toBe(false);
    expect(offersRegistration(toEventView(publicEvent({ requires_registration: false }))!)).toBe(
      false,
    );
  });

  it('kart listesi public olmayanı süzer', () => {
    const list = getListEventsResponseMock();
    const items = list.items.map((e, i) => ({
      ...e,
      visibility: i === 0 ? ('members' as const) : ('public' as const),
      status: 'published' as const,
    }));
    expect(toEventCards(items)).toHaveLength(items.length - 1);
  });
});

describe('etkinlik SEO', () => {
  it('açıklama: özet, yoksa açıklama metni', () => {
    expect(eventDescription(toEventView(publicEvent())!)).toBe('Go ile servis yazımı');
    const noSummary = publicEvent({
      summary: undefined,
      description_json: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Uzun açıklama' }] }],
      },
    });
    expect(eventDescription(toEventView(noSummary)!)).toBe('Uzun açıklama');
  });

  it('JSON-LD Event: durum, katılım biçimi, yer; çevrim içi adres yok', () => {
    const ld = eventJsonLd(
      toEventView(publicEvent({ status: 'cancelled', online_url: 'https://meet.example/x' }))!,
      'https://koro.example/etkinlikler/x',
      'https://koro.example/kulupler/odtu-robotik',
    ) as Record<string, unknown>;
    expect(ld).toMatchObject({
      '@type': 'Event',
      name: 'Go atölyesi',
      startDate: '2027-03-10T15:00:00Z',
      eventStatus: 'https://schema.org/EventCancelled',
      eventAttendanceMode: 'https://schema.org/MixedEventAttendanceMode',
      organizer: { name: 'ODTÜ Robotik', url: 'https://koro.example/kulupler/odtu-robotik' },
    });
    expect(ld.location).toEqual([
      expect.objectContaining({ '@type': 'Place', name: 'Kültür Merkezi' }),
      { '@type': 'VirtualLocation' },
    ]);
    expect(JSON.stringify(ld)).not.toContain('meet.example');
  });
});
