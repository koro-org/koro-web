import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * İstemcide sır saklanmaz (WEB-004 kabul kriteri; kaynak taraması):
 * - MFA kurulum sırrı, kurtarma kodları, doğrulama kodu ve davet belirteci (WEB-034) dönen/alan uçlar Orval'ın
 *   mutation hook'larıyla değil ham istek fonksiyonlarıyla çağrılır: hook, yanıtı ve değişkenleri TanStack
 *   `MutationCache`'te tutar.
 * - İmzalı indirme adresi ve bilet (QR yükü taşıyıcı kimlik bilgisidir) sorgu hook'uyla alınmaz (sorgu önbelleğine
 *   girer); bilet `useEphemeralRead` ile bileşen belleğinde okunur.
 * - QR (Q-19): `otpauth_uri` ve `qr_payload` yalnız kendi bileşenlerinde, yalnız `QrCode`'a verilir; QR bileşeni
 *   SVG'yi React öğesi olarak çizer (HTML enjeksiyonu, `<img>`/`data:`/`blob:` adresi, satır içi stil yok → CSP).
 * - Uygulama kodu tarayıcı deposuna (Web Storage, IndexedDB, cookie) yazmaz. **Tek, adlandırılmış istisna**
 *   (Q-30, WEB-028): şirket sepetinin deposu `features/purchases/cart/store.ts` yalnız `sessionStorage` kullanır; yazdığı
 *   kaydın şeması `cart/store.test.ts`'te sabittir (teklif kimliği, adet, başlık + sipariş denemesinin anahtarı; tutar ve
 *   kişisel veri yok). Arayüz kodu (`features/`,
 *   `components/`) konsola yazdırmaz (sunucu kapanış logu `lib/shutdown.ts` bu kuralın dışında).
 */
const src = fileURLToPath(new URL('../..', import.meta.url));

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return ['generated', 'test'].includes(entry.name) ? [] : sources(path);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const files = sources(src).map((path) => ({
  path: relative(src, path),
  text: readFileSync(path, 'utf8'),
}));

const offenders = (pattern: RegExp, scope: (path: string) => boolean = () => true) =>
  files.filter(({ path, text }) => scope(path) && pattern.test(text)).map(({ path }) => path);

/** Tarayıcı deposu yasağının tek istisnası (WEB-028). */
const CART_STORE = 'features/purchases/cart/store.ts';

const ui = (path: string) => /^(features|components)\//.test(path);

describe('istemcide sır yok', () => {
  it('sır/kod taşıyan uçlar mutation hook’uyla çağrılmaz', () => {
    expect(offenders(/\buse(EnrollTotp|ConfirmTotp|RegenerateRecoveryCodes|VerifyMfa)\b/)).toEqual(
      [],
    );
    // Davet belirteci (WEB-034): yalnız ham istekle ve yalnız davet sayfasından gönderilir.
    expect(offenders(/\buseAcceptOrgInvitation\b/)).toEqual([]);
    expect(offenders(/\bacceptOrgInvitation\(/)).toEqual([
      'features/invitations/components/invitation-accept.tsx',
    ]);
  });

  it('imzalı indirme adresleri ve bilet sorgu/mutation hook’uyla alınmaz', () => {
    expect(
      offenders(
        /\buse(DownloadMyCv|DownloadMyDataExport|DownloadEventExport|DownloadCompanyStudentCv)\b/,
      ),
    ).toEqual([]);
    expect(offenders(/\buse(GetMyTicket|ReissueMyTicket)\b/)).toEqual([]);
  });

  it('org panelinin kişisel okumaları sorgu hook’uyla alınmaz; dışa aktarma adresi yalnız tıklanınca açılır', () => {
    expect(
      offenders(
        /\buse(ListOrgMembers|GetOrgMember|GetMemberCard|ListOrgInvitations|ListEventRegistrations|GetEventRegistration|ListCheckins|ListEventExports|ListEventStaff)\b/,
      ),
    ).toEqual([]);
    const downloads = files.filter(({ text }) => /\bdownloadEventExport\(/.test(text));
    expect(downloads.map(({ path }) => path)).toEqual([
      'features/events-manage/components/export-manager.tsx',
    ]);
    const text = downloads[0]!.text;
    expect(text.match(/\bdownloadEventExport\(/g)).toHaveLength(1);
    expect(text).toMatch(/openSignedDownload\(\(\) => downloadEventExport\([^)]*NO_STORE\)\)/);
  });

  it('tarayıcı deposu ve konsol kullanılmaz (tek istisna: sepetin sessionStorage’ı)', () => {
    expect(
      offenders(
        /\b(localStorage|sessionStorage|indexedDB|document\.cookie)\b/,
        (path) => path !== CART_STORE,
      ),
    ).toEqual([]);
    expect(offenders(/\b(localStorage|indexedDB|document\.cookie)\b/)).toEqual([]);
    expect(offenders(/\bsessionStorage\b/)).toEqual([CART_STORE]);
    expect(offenders(/\bconsole\.(log|info|debug|warn|error)\b/, ui)).toEqual([]);
  });

  it('otpauth URI’si ve bilet yükü yalnız QR bileşenine verilir (bağlantı/metin değil)', () => {
    expect(offenders(/otpauth_uri/)).toEqual(['features/security/components/mfa-section.tsx']);
    expect(offenders(/qr_payload/)).toEqual(['features/my-events/components/ticket-panel.tsx']);
    const mfa = files.find((f) => f.path.endsWith('mfa-section.tsx'))!.text;
    expect(mfa).toMatch(/<QrCode value=\{secret\.uri\}/);
    expect(mfa.match(/secret\.uri/g)).toHaveLength(1);
    const ticket = files.find((f) => f.path.endsWith('ticket-panel.tsx'))!.text;
    expect(ticket.match(/\.qr_payload/g)).toHaveLength(1);
    expect(ticket).toMatch(/<QrCode value=\{ticket\.qr_payload\}/);
  });

  it('QR bileşeni CSP uyumlu: HTML enjeksiyonu, görsel adresi, satır içi stil yok', () => {
    const qr = files
      .find((f) => f.path === 'components/qr-code.tsx')!
      .text.replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    expect(qr).not.toMatch(
      /dangerouslySetInnerHTML|<img|data:|blob:|createObjectURL|style=|innerHTML/,
    );
  });
});
