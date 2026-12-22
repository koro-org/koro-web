import { describe, expect, it } from 'vitest';

import { SITE_ICON_FILE } from '@/features/pwa/files';

import { GET as pwaFile } from '../pwa/[file]/route';
import { GET } from './route';

describe('GET /favicon.ico', () => {
  it('sayfaların simgesiyle aynı PNG', async () => {
    const res = GET();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(res.headers.get('cache-control')).toBe('public, max-age=86400');
    const page = await pwaFile(new Request(`https://koro.test/pwa/${SITE_ICON_FILE}`), {
      params: Promise.resolve({ file: SITE_ICON_FILE }),
    });
    expect(Buffer.from(await res.arrayBuffer()).equals(Buffer.from(await page.arrayBuffer()))).toBe(
      true,
    );
  });
});
