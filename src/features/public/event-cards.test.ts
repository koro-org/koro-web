import { describe, expect, it } from 'vitest';

import { sortSocialLinks } from '@/components/koro/sosyal-baglantilar';
import type { EventCardView } from '@/features/events/view';

import { koroEventKart, sortEventCards, withUniversity } from './event-cards';

const view = (over: Partial<EventCardView> = {}): EventCardView => ({
  eventId: 'e1',
  slug: 'go',
  title: 'Go',
  category: 'workshop',
  format: 'in_person',
  status: 'published',
  startsAt: '2027-03-10T15:00:00Z',
  endsAt: '2027-03-10T18:00:00Z',
  timeZone: 'Europe/Istanbul',
  locationName: 'B-Blok',
  city: 'Ankara',
  organizer: { kind: 'club', orgId: 'org-1', name: 'Sky Lab', slug: 'sky-lab' },
  ...over,
});

describe('koroEventKart', () => {
  it('Koro etkinliği: ayrıntı yolu, yer, yedek kapak düzenleyene göre; kaynak yok', () => {
    expect(koroEventKart(view())).toEqual({
      id: 'e1',
      kind: 'koro',
      href: '/etkinlikler/e1-go',
      title: 'Go',
      startsAt: '2027-03-10T15:00:00Z',
      endsAt: '2027-03-10T18:00:00Z',
      timeZone: 'Europe/Istanbul',
      organizer: { name: 'Sky Lab' },
      place: 'B-Blok · Ankara',
      coverSeed: 'sky-lab',
    });
  });

  it('salon yoksa şehir tek kez görünür, okul yalnızca bilinen kaynaktan eklenir', () => {
    const card = koroEventKart(view({ locationName: undefined }));
    expect(card.place).toBe('Ankara');
    expect(koroEventKart(view({ locationName: 'Ankara' })).place).toBe('Ankara');
    expect(withUniversity([card], 'YTÜ')[0]?.organizer).toEqual({
      name: 'Sky Lab',
      university: 'YTÜ',
    });
    expect(withUniversity([card])[0]?.organizer).toEqual({ name: 'Sky Lab' });
    const named = { ...card, organizer: { name: 'YTÜ Robotik' } };
    expect(withUniversity([named], 'YTÜ')[0]).toBe(named);
  });

  it('çevrim içi, iptal, kapak; kulüp sayfasında düzenleyen satırı yok', () => {
    const card = koroEventKart(
      { ...view({ format: 'online', status: 'cancelled' }), coverUrl: 'https://m.example/a.webp' },
      { organizer: false },
    );
    expect(card).toMatchObject({
      online: true,
      cancelled: true,
      imageUrl: 'https://m.example/a.webp',
    });
    expect(card).not.toHaveProperty('organizer');
    expect(card).not.toHaveProperty('place');
  });
});

describe('sortEventCards', () => {
  const card = (id: string, startsAt: string) => koroEventKart(view({ eventId: id, startsAt }));
  it('yakın önce ya da en yeni önce; aynı kayıt bir kez', () => {
    const a = card('a', '2027-01-02T00:00:00Z');
    const b = card('b', '2027-01-01T00:00:00Z');
    expect(sortEventCards([a, b, a]).map((c) => c.id)).toEqual(['b', 'a']);
    expect(sortEventCards([b, a], 'desc').map((c) => c.id)).toEqual(['a', 'b']);
  });
});

describe('sortSocialLinks', () => {
  it('Instagram önce, sonra web sitesi, sonra ad sırası', () => {
    const links = ['youtube', 'website', 'linkedin', 'instagram'].map((network) => ({
      network,
      url: `https://${network}.example`,
    }));
    expect(sortSocialLinks(links).map((l) => l.network)).toEqual([
      'instagram',
      'website',
      'linkedin',
      'youtube',
    ]);
  });
});
