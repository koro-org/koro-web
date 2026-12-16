import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Rota envanteri (WEB-059): uçtan uca erişilebilirlik testinin sayfa listesi elle yazılmaz, `src/app/[locale]`
 * altındaki her `page.tsx`'ten üretilir. Yeni sayfa eklendiğinde kendiliğinden denetime girer; dinamik parametresinin
 * değeri bilinmiyorsa test listesi kurulurken hata verir (sessizce atlanmaz).
 */
export type RouteGroup = 'public' | 'auth' | 'email' | 'app' | 'org' | 'admin';

export type RouteEntry = {
  /** Next yol kalıbı, dil öneki ve rota grubu olmadan: `/kulup/[org]/etkinlikler/[etkinlik]`. */
  pattern: string;
  group: RouteGroup;
};

const GROUPS: readonly RouteGroup[] = ['public', 'auth', 'email', 'app', 'org', 'admin'];

const ROOT = path.join(fileURLToPath(new URL('..', import.meta.url)), 'src', 'app', '[locale]');

/**
 * Kök yakalayıcı (WEB-119): `[locale]/[...yol]` sayfa değil, eşleşmeyen adresi `notFound()` ile site kabuklu 404'e
 * düşüren yönlendirici. Envantere girmez; 404 ekranı `mobile-a11y.spec.ts` "404" testinde denetlenir.
 */
export const NOT_FOUND_CATCH_ALL = '[...yol]';

/**
 * `page.tsx` taşıyan her klasör bir rota; `_özel`, `@paralel` ve `(.)araya-giren` klasörler ile kök 404 yakalayıcısı
 * (`NOT_FOUND_CATCH_ALL`) sayfa değildir.
 */
export function listRoutes(root: string = ROOT): RouteEntry[] {
  const out: RouteEntry[] = [];
  const walk = (dir: string, segments: string[]) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (/^[_@]|^\(\.+\)/.test(entry.name)) continue;
        if (segments.length === 0 && entry.name === NOT_FOUND_CATCH_ALL) continue;
        walk(path.join(dir, entry.name), [...segments, entry.name]);
      } else if (entry.name === 'page.tsx') {
        out.push(toEntry(segments));
      }
    }
  };
  walk(root, []);
  return out.sort((a, b) => a.pattern.localeCompare(b.pattern));
}

function toEntry(segments: string[]): RouteEntry {
  const groups = segments.filter((s) => /^\(.+\)$/.test(s)).map((s) => s.slice(1, -1));
  const group = groups[0] as RouteGroup | undefined;
  if (!group || !GROUPS.includes(group)) {
    throw new Error(
      `rota grubu bilinmiyor: ${segments.join('/')} (beklenen: ${GROUPS.join(', ')})`,
    );
  }
  const pattern = `/${segments.filter((s) => !/^\(.+\)$/.test(s)).join('/')}`;
  return { pattern, group };
}

/** `[ad]` parametrelerini sırayla doldurur; `value(ad, öncesi)` öncesindeki yol parçalarını da alır. */
export function fillPattern(
  pattern: string,
  value: (name: string, before: readonly string[]) => string | undefined,
): string {
  const parts = pattern.split('/');
  return parts
    .map((part, index) => {
      const match = /^\[([A-Za-z]+)\]$/.exec(part);
      if (!match) return part;
      const filled = value(match[1]!, parts.slice(0, index).filter(Boolean));
      if (filled === undefined) {
        throw new Error(`${pattern}: [${match[1]}] parametresinin e2e değeri yok (routeParam)`);
      }
      return encodeURIComponent(filled);
    })
    .join('/');
}
