import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ANON_PROFILE_ID,
  CLUB_ID,
  CLUB_SLUG,
  COMPANY_ID,
  COMPANY_SLUG,
  CONTACT_REQUEST_ID,
  CONVERSATION_ID,
  DPO_SESSION_VALUE,
  EVENT_ID,
  EVENT_SLUG,
  MEMBERS_EVENT_ID,
  MEMBERS_EVENT_SLUG,
  MESSAGE_REPORT_ID,
  RECORD_ID,
  REGISTRATION_ID,
  UNIVERSITY_ID,
} from './fixtures';
import { INQUIRIES_SESSION_VALUE } from './inquiries';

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

// --- Dinamik parametrelerin e2e değerleri (WEB-059; WEB-123'te `mobile-a11y.spec.ts`'ten taşındı: görüntü aracının
// 360 px denetimi de aynı envanteri açar) ---

export const EVENT_KEY = `${EVENT_ID}-${EVENT_SLUG}`;
const MEMBERS_EVENT_KEY = `${MEMBERS_EVENT_ID}-${MEMBERS_EVENT_SLUG}`;

/** Oturumsuz açılan rota grupları; gerisi oturumlu. */
export const SIGNED_OUT_GROUPS: readonly RouteGroup[] = ['public', 'auth', 'email'];

/** Varsayılan oturumda kapalı olan sayfalar: denetim açık oldukları oturumla (WEB-189; kapalı hâli kendi testinde). */
export const ROUTE_SESSIONS: Readonly<Record<string, string>> = {
  // Form yalnız KVKK sorumlusuna açık (WEB-207); öteki rol "erişimin yok" görür.
  '/admin/kvkk/basvurular/yeni': DPO_SESSION_VALUE,
  ...Object.fromEntries(
    [
      '/sirket/[org]/konusmalar/kulupler',
      '/sirket/[org]/konusmalar/kulupler/[talep]',
      '/kulup/[org]/talepler',
      '/kulup/[org]/talepler/[talep]',
      '/kulup/[org]/talepler/engellenenler',
      '/universite/[org]/talepler',
      '/universite/[org]/talepler/[talep]',
      '/universite/[org]/talepler/engellenenler',
    ].map((pattern) => [pattern, INQUIRIES_SESSION_VALUE]),
  ),
};

/** Org panelinin kökü → sabit kuruluş. */
const PANEL_ORGS: Readonly<Record<string, string>> = {
  kulup: CLUB_ID,
  sirket: COMPANY_ID,
  universite: UNIVERSITY_ID,
};

/** Sabit verisi olan parametreler (her yerde aynı değer). */
const FIXED_PARAMS: Readonly<Record<string, string>> = {
  etkinlik: EVENT_ID,
  requestId: CONTACT_REQUEST_ID,
  conversationId: CONVERSATION_ID,
  konusma: CONVERSATION_ID,
  sikayet: MESSAGE_REPORT_ID,
  profil: ANON_PROFILE_ID,
  kulup: CLUB_ID,
  universite: UNIVERSITY_ID,
  kurulus: COMPANY_ID,
  // Abonelikten çıkma belirteci: BE-153 opak biçim (base64url, 43 karakter).
  token: `e2e${'A'.repeat(40)}`,
};

/**
 * Sabit verisi olmayan kayıt kimlikleri: yanıt sözleşmeden üretilir. Org panelinde kayıt kimliği yerine org'un kendi
 * kimliği verilir: taklit, yolunda sabit kuruluş geçen yanıtın sahiplik alanlarını ona çevirir (`adoptOrg`), panelin
 * "başka org'un kaydı → 404" denetimi geçer.
 */
const RECORD_PARAMS = new Set([
  'alacakli',
  'basvuru',
  'fatura',
  'gonderi',
  'hak',
  'hakedis',
  'havale',
  'kayit',
  'kullanici',
  'odeme',
  'ogrenci',
  'segment',
  'siparis',
  'surum',
  'talep',
  'taraf',
  'teklif',
  // Toplanan etkinliğin public ayrıntısı (WEB-092). Toplama kaynağının eski `[kaynak]` sayfası WEB-101'de yan panele
  // taşındı (308, `MOVED_PATHS`): `/admin/toplama/kaynaklar?secili=<uuid>`.
  'toplanan',
  'uyelik',
]);

export function routeParam(name: string, before: readonly string[]): string | undefined {
  const area = before[0] ?? '';
  if (name === 'org') return PANEL_ORGS[area];
  if (name === 'slug') {
    return {
      etkinlikler: EVENT_KEY,
      kulupler: CLUB_SLUG,
      sirketler: COMPANY_SLUG,
      etkinliklerim: MEMBERS_EVENT_KEY,
    }[area];
  }
  // Bilet ve kayıt (WEB-110): öğrencinin sabit kaydı (`/biletler/[kayit]`).
  if (name === 'kayit' && area === 'biletler') return REGISTRATION_ID;
  if (FIXED_PARAMS[name]) return FIXED_PARAMS[name];
  if (!RECORD_PARAMS.has(name)) return undefined;
  return PANEL_ORGS[area] ?? RECORD_ID;
}
