import { describe, expect, it } from 'vitest';

import { ICON_FILES } from '@/features/pwa/files';

import { GET, generateStaticParams } from './route';

const get = (file: string) =>
  GET(new Request(`https://koro.test/pwa/${file}`), {
    params: Promise.resolve({ file }),
  });

/** PNG başlığından genişlik/yükseklik (IHDR). */
function pngSize(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

describe('GET /pwa/[file]', () => {
  it('bütün dosyalar derlemede üretilir', () => {
    expect(generateStaticParams().map((p) => p.file)).toContain('offline.tr.html');
    expect(generateStaticParams()).toHaveLength(9);
  });

  it('bilinmeyen dosya 404 (prototip adı da)', async () => {
    for (const file of ['yok.png', 'constructor', '__proto__', '..%2Fsw.js']) {
      expect((await get(file)).status).toBe(404);
    }
  });

  it('manifest: application/manifest+json, dilin metniyle', async () => {
    const res = await get('manifest.en.webmanifest');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/manifest+json; charset=utf-8');
    const body = await res.json();
    expect(body).toMatchObject({
      name: 'Koro',
      lang: 'en',
      start_url: '/en',
      display: 'standalone',
    });
    const tr = await (await get('manifest.tr.webmanifest')).json();
    expect(tr.description).not.toBe(body.description);
  });

  it('çevrimdışı sayfası: kendi sıkı CSP’si, noindex, Türkçe metin', async () => {
    const res = await get('offline.tr.html');
    expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(res.headers.get('content-security-policy')).toMatch(
      /^default-src 'none'; style-src 'sha256-/,
    );
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    const html = await res.text();
    expect(html).toContain('<html lang="tr">');
    expect(html).toContain('İnternete bağlı değilsin.');
    expect(await (await get('offline.en.html')).text()).toContain('not connected to the internet.');
  });

  it.each(Object.entries(ICON_FILES))('%s: PNG, %o', async (file, icon) => {
    const res = await get(file);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect([...bytes.subarray(1, 4)]).toEqual([0x50, 0x4e, 0x47]); // "PNG"
    expect(pngSize(bytes)).toEqual({ width: icon.size, height: icon.size });
  });
});
