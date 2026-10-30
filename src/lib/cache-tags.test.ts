import { describe, expect, it } from 'vitest';

import {
  clubTag,
  companyTag,
  eventPageTags,
  eventTag,
  orgTag,
  postPageTags,
  postTag,
  SITEMAP_TAG,
} from './cache-tags';
import { revalidateBody } from './revalidate';

const POST = '0193a5b2-7c1d-7e4f-8a9b-0c1d2e3f4a5b';

describe('cache etiketleri (Go webcache sözleşmesi, BE-106/BE-149)', () => {
  it('adlar Go göndericisiyle birebir', () => {
    expect(clubTag('odtu-robotik')).toBe('club:odtu-robotik');
    expect(companyTag('acme')).toBe('company:acme');
    expect(eventTag('bahar-2027')).toBe('event:bahar-2027');
    expect(postTag(POST)).toBe(`post:${POST}`);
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

  it('gönderi sayfası yayınlayan kuruluşun etiketini de taşır', () => {
    expect(postPageTags(POST, { kind: 'club', slug: 'odtu-robotik' })).toEqual([
      `post:${POST}`,
      'club:odtu-robotik',
    ]);
    expect(postPageTags(POST, { kind: 'company', slug: 'acme' })).toEqual([
      `post:${POST}`,
      'company:acme',
    ]);
    expect(postPageTags(POST, { kind: 'university', slug: 'odtu' })).toEqual([`post:${POST}`]);
    expect(postPageTags(POST, null)).toEqual([`post:${POST}`]);
  });

  it('üretilen etiketler webhook gövdesince kabul edilir', () => {
    const tags = [
      ...eventPageTags('bahar-2027', { kind: 'company', slug: 'acme' }),
      ...postPageTags(POST, { kind: 'club', slug: 'odtu-robotik' }),
      clubTag('odtu-robotik'),
      SITEMAP_TAG,
    ];
    expect(revalidateBody.safeParse({ tags }).success).toBe(true);
  });
});
