import { describe, expect, it } from 'vitest';

import { publicMediaUrl } from './media';
import {
  clubPath,
  eventPath,
  isOrgSlug,
  orgPath,
  orgPostsPath,
  postPath,
  readCursor,
} from './paths';
import { languageAlternates, publicPageMetadata, serializeJsonLd } from './seo';
import { htmlToText, safeExternalUrl, summarize } from './text';
import { signInHref } from './components/sign-in-action';

const ENV = { KORO_PUBLIC_SITE_URL: 'https://koro.example', KORO_NOINDEX: false };

describe('public yollar', () => {
  it('org türüne göre sayfa', () => {
    expect(orgPath('club', 'a')).toBe('/kulupler/a');
    expect(orgPath('company', 'b')).toBe('/sirketler/b');
    expect(orgPath('university', 'odtu')).toBeUndefined();
    expect(orgPath('club', '')).toBeUndefined();
    expect(eventPath('id', 'x')).toBe('/etkinlikler/id-x');
  });

  it('gönderi sayfası ve kuruluşun duyuru listesi (WEB-035)', () => {
    expect(postPath('id')).toBe('/gonderiler/id');
    expect(orgPostsPath('club', 'a')).toBe('/kulupler/a/duyurular');
    expect(orgPostsPath('company', 'b')).toBe('/sirketler/b/duyurular');
    expect(orgPostsPath('university', 'odtu')).toBeUndefined();
  });

  it('org slug doğrulaması (Go kuralı)', () => {
    expect(isOrgSlug('odtu-robotik')).toBe(true);
    for (const s of ['', 'A', 'a--b', '-a', 'a/b', 'ç', 'a'.repeat(81)])
      expect(isOrgSlug(s)).toBe(false);
  });

  it('imleç: tek değer, ≤ 512', () => {
    expect(readCursor('abc')).toBe('abc');
    expect(readCursor(['x', 'y'])).toBe('x');
    expect(readCursor('a'.repeat(513))).toBeUndefined();
    expect(readCursor(undefined)).toBeUndefined();
  });

  it('oturum eylemi girişe, dönüşte sayfaya götürür', () => {
    expect(signInHref(clubPath('a'))).toEqual({
      pathname: '/giris',
      query: { next: '/kulupler/a' },
    });
  });
});

describe('publicPageMetadata', () => {
  const page = {
    path: '/kulupler/odtu-robotik',
    title: 'ODTÜ Robotik',
    description: 'Robot',
    siteName: 'Koro',
  };

  it('kanonik + hreflang + OG (varsayılan dil öneksiz)', () => {
    const m = publicPageMetadata({ ...page, locale: 'tr' }, ENV);
    expect(m.alternates?.canonical).toBe('https://koro.example/kulupler/odtu-robotik');
    expect(m.alternates?.languages).toEqual({
      tr: 'https://koro.example/kulupler/odtu-robotik',
      en: 'https://koro.example/en/kulupler/odtu-robotik',
      'x-default': 'https://koro.example/kulupler/odtu-robotik',
    });
    expect(m.openGraph).toMatchObject({
      url: 'https://koro.example/kulupler/odtu-robotik',
      title: 'ODTÜ Robotik',
      locale: 'tr_TR',
      siteName: 'Koro',
    });
    expect(m.robots).toEqual({ index: true, follow: true });
    expect(m.openGraph).not.toHaveProperty('images');
  });

  it('İngilizce kanonik /en önekli', () => {
    const m = publicPageMetadata({ ...page, locale: 'en' }, ENV);
    expect(m.alternates?.canonical).toBe('https://koro.example/en/kulupler/odtu-robotik');
    expect(m.openGraph).toMatchObject({ locale: 'en_US' });
  });

  it('dizine girmeyen sayfa ve KORO_NOINDEX', () => {
    expect(publicPageMetadata({ ...page, locale: 'tr', indexable: false }, ENV).robots).toEqual({
      index: false,
      follow: true,
    });
    expect(
      publicPageMetadata({ ...page, locale: 'tr' }, { ...ENV, KORO_NOINDEX: true }).robots,
    ).toEqual({ index: false, follow: true });
  });

  it('OG görseli yalnız verilen kalıcı adres; kapak geniş Twitter kartı', () => {
    const url = 'https://media.koro.example/koro-public/org-logo/ab12.webp';
    const logo = publicPageMetadata({ ...page, locale: 'tr', image: { url, kind: 'logo' } }, ENV);
    expect(logo.openGraph).toMatchObject({ images: [{ url, alt: 'ODTÜ Robotik' }] });
    expect(logo.twitter).toMatchObject({ card: 'summary', images: [url] });
    const cover = publicPageMetadata({ ...page, locale: 'tr', image: { url, kind: 'cover' } }, ENV);
    expect(cover.twitter).toMatchObject({ card: 'summary_large_image' });
    expect(publicPageMetadata({ ...page, locale: 'tr' }, ENV).twitter).not.toHaveProperty('images');
  });

  it('ana sayfa alternatifleri', () => {
    expect(languageAlternates('/', 'https://koro.example')).toEqual({
      tr: 'https://koro.example/',
      en: 'https://koro.example/en',
      'x-default': 'https://koro.example/',
    });
  });
});

describe('serializeJsonLd', () => {
  it('</script> kaçışını engeller', () => {
    const out = serializeJsonLd({ name: '</script><script>alert(1)</script>', x: ' ' });
    expect(out).not.toContain('<');
    expect(out).not.toContain(' ');
    expect(JSON.parse(out)).toEqual({ name: '</script><script>alert(1)</script>', x: ' ' });
  });
});

describe('metin yardımcıları', () => {
  it('summarize', () => {
    expect(summarize('  a \n b ')).toBe('a b');
    expect(summarize('')).toBeUndefined();
    const long = 'kelime '.repeat(40);
    const s = summarize(long, 50)!;
    expect(s.length).toBeLessThanOrEqual(50);
    expect(s.endsWith('…')).toBe(true);
  });

  it('safeExternalUrl', () => {
    expect(safeExternalUrl('https://ornek.org')).toBe('https://ornek.org/');
    for (const bad of [
      'http://ornek.org',
      'javascript:alert(1)',
      '/goreli',
      'https://u:p@x.org',
      'x',
    ]) {
      expect(safeExternalUrl(bad)).toBeUndefined();
    }
    expect(safeExternalUrl('mailto:a@b.org')).toBeUndefined();
    expect(safeExternalUrl('mailto:a@b.org', { mailto: true })).toBe('mailto:a@b.org');
  });
});

describe('htmlToText', () => {
  it('etiketleri atar, varlıkları çözer, HTML üretmez', () => {
    expect(htmlToText('<p>Kısa <strong>bilgi</strong> &amp; not</p><p>İkinci</p>')).toBe(
      'Kısa bilgi & not İkinci',
    );
    expect(htmlToText('<a href="javascript:x">tık</a>&lt;script&gt;')).toBe('tık<script>');
    expect(htmlToText('<br>')).toBeUndefined();
    expect(htmlToText(undefined)).toBeUndefined();
  });
});

describe('publicMediaUrl (BE-120)', () => {
  const ORIGIN = 'https://media.koro.example';
  const URL_OK = `${ORIGIN}/koro-public/org-logo/ab12.webp`;

  it('yalnız public medya origin’indeki kalıcı adres', () => {
    expect(publicMediaUrl(URL_OK, ORIGIN)).toBe(URL_OK);
  });

  it.each([
    ['alan yok', undefined, ORIGIN],
    ['origin tanımsız', URL_OK, undefined],
    [
      'başka origin (imzalı depolama adresi)',
      'https://s3.koro.example/x?X-Amz-Signature=a',
      ORIGIN,
    ],
    ['http', 'http://media.koro.example/koro-public/x.webp', ORIGIN],
    ['kimlik bilgili', 'https://u:p@media.koro.example/x.webp', ORIGIN],
    ['kök', `${ORIGIN}/`, ORIGIN],
    ['biçim dışı', 'javascript:alert(1)', ORIGIN],
  ])('%s → görsel yok', (_, value, origin) =>
    expect(publicMediaUrl(value, origin)).toBeUndefined(),
  );
});
