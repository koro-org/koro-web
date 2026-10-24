import { describe, expect, it } from 'vitest';

import { clubTag, companyTag, eventPageTags, eventTag, orgTag, SITEMAP_TAG } from './cache-tags';
import { revalidateBody } from './revalidate';

describe('cache etiketleri (Go webcache sözleşmesi, BE-106)', () => {
  it('adlar Go göndericisiyle birebir', () => {
    expect(clubTag('odtu-robotik')).toBe('club:odtu-robotik');
    expect(companyTag('acme')).toBe('company:acme');
    expect(eventTag('bahar-2027')).toBe('event:bahar-2027');
    expect(SITEMAP_TAG).toBe('sitemap');
  });

  it('org türü: kulüp ve şirket sayfası var, üniversite/platform yok', () => {
    expect(orgTag('club', 'a')).toBe('club:a');
    expect(orgTag('company', 'b')).toBe('company:b');
    expect(orgTag('university', 'odtu')).toBeUndefined();
    expect(orgTag('platform', 'koro')).toBeUndefined();
    expect(orgTag('club', '')).toBeUndefined();
  });

  it('etkinlik sayfası düzenleyen org etiketini de taşır', () => {
    expect(eventPageTags('bahar-2027', { kind: 'club', slug: 'odtu-robotik' })).toEqual([
      'event:bahar-2027',
      'club:odtu-robotik',
    ]);
    expect(eventPageTags('kariyer', { kind: 'university', slug: 'odtu' })).toEqual([
      'event:kariyer',
    ]);
    expect(eventPageTags('x', null)).toEqual(['event:x']);
  });

  it('üretilen etiketler webhook gövdesince kabul edilir', () => {
    const tags = [
      ...eventPageTags('bahar-2027', { kind: 'company', slug: 'acme' }),
      clubTag('odtu-robotik'),
      SITEMAP_TAG,
    ];
    expect(revalidateBody.safeParse({ tags }).success).toBe(true);
  });
});
