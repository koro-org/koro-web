import { PWA_FILES } from '@/features/pwa/files';
import { renderIcon } from '@/features/pwa/icon';
import { pwaShell } from '@/features/pwa/server';

/**
 * PWA kabuğunun dosyaları (WEB-057): `/pwa/<ad>` → manifestler, çevrimdışı sayfaları, simgeler (`features/pwa/files.ts`
 * tablosu). İstek verisi okunmaz; hepsi derlemede üretilir (Cache Components: dinamik veri yoksa GET önceden çizilir).
 * Kişisel veri yok, çerez okunmaz/yazılmaz. Dil öneki ve sayfa CSP'si uygulanmaz (`src/proxy.ts` matcher: noktalı
 * yol); çevrimdışı sayfası kendi sıkı CSP'sini taşır.
 */
export function generateStaticParams() {
  return Object.keys(PWA_FILES).map((file) => ({ file }));
}

const TEXT_CACHE = 'public, max-age=0, must-revalidate';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ file: string }> },
): Promise<Response> {
  const { file } = await params;
  const entry = Object.hasOwn(PWA_FILES, file) ? PWA_FILES[file] : undefined;
  if (!entry) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });

  if (entry.kind === 'icon') {
    const image = renderIcon(entry);
    image.headers.set('Cache-Control', 'public, max-age=86400');
    return image;
  }

  const shell = await pwaShell();
  const body = shell.texts.get(file)!;
  if (entry.kind === 'manifest') {
    return new Response(body, {
      headers: {
        'Content-Type': 'application/manifest+json; charset=utf-8',
        'Cache-Control': TEXT_CACHE,
      },
    });
  }
  return new Response(body, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': TEXT_CACHE,
      'Content-Security-Policy': shell.offlineCsp,
      'X-Robots-Tag': 'noindex',
    },
  });
}
