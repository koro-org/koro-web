import { describe, expect, it } from 'vitest';

import type { EventCardView } from '@/features/events/view';
import type { ImportedEventView } from '@/features/imported-events/view';

import { CAMPUS_STRIP, campusSections } from './campus';

/** Çarşamba 2027-03-10 12:00 Türkiye saati: bu hafta 10–14 Mart. */
const NOW = Date.parse('2027-03-10T09:00:00Z');
const event = (id: string, startsAt: string, category = 'workshop'): EventCardView => ({
  eventId: id,
  slug: id,
  title: id,
  category,
  format: 'in_person',
  status: 'published',
  startsAt,
  endsAt: startsAt,
  timeZone: 'Europe/Istanbul',
  organizer: { kind: 'club', orgId: 'org-1', name: 'Kulüp', slug: 'kulup' },
});

describe('campusSections', () => {
  it('bu hafta: bugünden Pazar sonuna (Türkiye saati); kategoriler çoktan aza', () => {
    const sections = campusSections(
      [
        event('pazartesi', '2027-03-15T07:00:00Z', 'talk'),
        event('pazar-gece', '2027-03-14T20:30:00Z'), // 23:30 TR, hâlâ bu hafta
        event('bugun', '2027-03-10T15:00:00Z'),
      ],
      NOW,
    );
    expect(sections.thisWeek).toBe(true);
    expect(sections.events.map((e) => e.id)).toEqual(['bugun', 'pazar-gece']);
    expect(sections.categories).toEqual([
      { category: 'workshop', count: 2 },
      { category: 'talk', count: 1 },
    ]);
  });

  it('bu hafta yoksa yaklaşanların ilki (en çok şerit kadar)', () => {
    const later = Array.from({ length: CAMPUS_STRIP + 2 }, (_, i) =>
      event(`e${i}`, `2027-04-${String(i + 1).padStart(2, '0')}T10:00:00Z`),
    );
    const sections = campusSections(later, NOW);
    expect(sections.thisWeek).toBe(false);
    expect(sections.events).toHaveLength(CAMPUS_STRIP);
    expect(sections.events[0]?.id).toBe('e0');
  });

  it('toplanan etkinlik aynı şeritte aynı kartla (07 Ç-4); kategori sayısına girmez', () => {
    const imported: ImportedEventView = {
      id: 'toplanan',
      title: 'Robotik Atölyesi',
      startsAt: '2027-03-11T13:00:00Z',
      allDay: false,
      category: 'talk',
      sourceHost: 'kulupler.ornek.edu.tr',
    };
    const sections = campusSections([event('bugun', '2027-03-10T15:00:00Z')], NOW, [imported]);
    expect(sections.events.map((e) => [e.id, e.kind])).toEqual([
      ['bugun', 'koro'],
      ['toplanan', 'imported'],
    ]);
    expect(sections.categories).toEqual([{ category: 'workshop', count: 1 }]);
  });

  it('etkinlik yok: boş', () => {
    expect(campusSections([], NOW)).toEqual({ events: [], thisWeek: false, categories: [] });
  });
});
