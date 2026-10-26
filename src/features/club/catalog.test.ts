import { describe, expect, it } from 'vitest';

import { catalogBody, catalogDefaults, catalogSchema } from './catalog';

const club = {
  club_id: 'c1',
  category: 'technology',
  join_policy: 'approval' as const,
  founded_year: 2012,
  social_links: { x: 'https://x.com/robotik', instagram: 'https://instagram.com/robotik' },
};

describe('kulüp katalog formu', () => {
  it('varsayılanlar: bağlantılar ada göre, yıl metin', () => {
    expect(catalogDefaults(club)).toEqual({
      category: 'technology',
      join_policy: 'approval',
      founded_year: '2012',
      links: [
        { network: 'instagram', url: 'https://instagram.com/robotik' },
        { network: 'x', url: 'https://x.com/robotik' },
      ],
    });
  });

  it('yalnız değişenler; bağlantılar bütünüyle; boş yıl 0 (temizle)', () => {
    const values = catalogSchema.parse({
      ...catalogDefaults(club),
      founded_year: '',
      links: [
        { network: 'instagram', url: ' https://instagram.com/yeni ' },
        { network: '', url: '' },
      ],
    });
    expect(catalogBody(values, { founded_year: true, links: [{ url: true }] })).toEqual({
      founded_year: 0,
      social_links: { instagram: 'https://instagram.com/yeni' },
    });
    expect(catalogBody(values, {})).toEqual({});
  });
});
