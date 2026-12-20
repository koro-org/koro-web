import { describe, expect, it } from 'vitest';

import type { ImportedEventView } from '@/features/imported-events/view';

import { importedEventKart, koroEventKart, sortEventCards } from './event-cards';

const view: ImportedEventView = {
  id: '0192f0a4-3333-7000-8000-000000000003',
  title: 'Robotik atölyesi',
  startsAt: '2026-12-05T13:00:00Z',
  allDay: false,
  category: 'workshop',
  locationText: 'Mühendislik Fakültesi B-204',
  sourceUrl: 'https://ytu.edu.tr/etkinlikler/robotik',
  sourceHost: 'www.ytu.edu.tr',
};

describe('importedEventKart (WEB-098)', () => {
  it('aynı kart modeli: toplanan türü, ayrıntı yolu, Türkiye saati, kaynak alan adı', () => {
    expect(importedEventKart(view)).toEqual({
      id: view.id,
      kind: 'imported',
      href: `/etkinlikler/toplanan/${view.id}`,
      title: 'Robotik atölyesi',
      startsAt: view.startsAt,
      timeZone: 'Europe/Istanbul',
      place: 'Mühendislik Fakültesi B-204',
      coverSeed: 'workshop',
      source: { kind: 'web', host: 'ytu.edu.tr', url: 'https://ytu.edu.tr/etkinlikler/robotik' },
    });
  });

  it('kulüp varsa düzenleyen ve kadraj onun (kulüp sayfasında satır yok); tüm gün; Instagram', () => {
    const club = {
      ...view,
      allDay: true,
      locationText: undefined,
      sourceHost: 'instagram.com',
      sourceUrl: 'https://www.instagram.com/p/abc/',
      club: { name: 'YTÜ Robotik', slug: 'ytu-robotik' },
    };
    expect(importedEventKart(club)).toMatchObject({
      allDay: true,
      organizer: { name: 'YTÜ Robotik' },
      coverSeed: 'ytu-robotik',
      source: { kind: 'instagram', url: 'https://www.instagram.com/p/abc/' },
    });
    expect(importedEventKart(club, { organizer: false })).not.toHaveProperty('organizer');
    expect(importedEventKart(club)).not.toHaveProperty('place');
  });

  it('toplanan kayıtta public afiş varsa yedek kadrajın önüne geçer', () => {
    const imageUrl = 'https://media.example/koro-public/imported/ab12.webp';
    expect(importedEventKart({ ...view, imageUrl }).imageUrl).toBe(imageUrl);
  });

  it('Koro ve toplanan kartı tek sırada birleşir; aynı kimlik iki türde ayrı kayıttır', () => {
    const koro = koroEventKart({
      eventId: view.id,
      slug: 'go',
      title: 'Go',
      category: 'workshop',
      format: 'in_person',
      status: 'published',
      startsAt: '2026-12-05T14:00:00Z',
      endsAt: '2026-12-05T16:00:00Z',
      timeZone: 'Europe/Istanbul',
      organizer: { kind: 'club', orgId: 'org-1', name: 'Sky Lab', slug: 'sky-lab' },
    });
    const imported = importedEventKart(view);
    expect(sortEventCards([koro, imported, imported]).map((c) => c.kind)).toEqual([
      'imported',
      'koro',
    ]);
  });
});
