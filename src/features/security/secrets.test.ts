import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * İstemcide sır saklanmaz (WEB-004 kabul kriteri; kaynak taraması):
 * - MFA kurulum sırrı, kurtarma kodları, doğrulama kodu ve davet belirteci (WEB-034) dönen/alan uçlar Orval'ın
 *   mutation hook'larıyla değil ham istek fonksiyonlarıyla çağrılır: hook, yanıtı ve değişkenleri TanStack
 *   `MutationCache`'te tutar. SMS uçları da (WEB-063, BE-172): telefon numarası, SMS kodu, yeniden doğrulama kanıtı
 *   ve girişin ikinci adımı (`completeMfaLogin`: TOTP/kurtarma/SMS kodu). SMS ile parola sıfırlamanın belirteci
 *   (`reset_token`, BE-240/WEB-127) yalnız sıfırlama bileşeninin durumunda.
 * - İmzalı indirme adresi ve bilet (QR yükü taşıyıcı kimlik bilgisidir) sorgu hook'uyla alınmaz (sorgu önbelleğine
 *   girer); bilet `useEphemeralRead` ile bileşen belleğinde okunur.
 * - QR (Q-19): `otpauth_uri` ve `qr_payload` yalnız kendi bileşenlerinde, yalnız `QrCode`'a verilir; QR bileşeni
 *   SVG'yi React öğesi olarak çizer (HTML enjeksiyonu, `<img>`/`data:`/`blob:` adresi, satır içi stil yok → CSP).
 * - Uygulama kodu tarayıcı deposuna (Web Storage, IndexedDB, cookie) yazmaz. **Adlandırılmış istisnalar:**
 *   (Q-30, WEB-028) şirket sepetinin deposu `features/purchases/cart/state.ts` yalnız `sessionStorage` kullanır; yazdığı
 *   kaydın şeması `cart/store.test.ts`'te sabittir (teklif kimliği, adet, başlık + sipariş denemesinin anahtarı; tutar ve
 *   kişisel veri yok). (WEB-058) web push kaydı `features/web-push/store.ts` yalnız `localStorage`'da tek anahtar: Go'nun
 *   abonelik kimliği + hesap kimliğinin özeti (kimlik, uç nokta, anahtar yok; `web-push/client.test.ts`), çıkışta
 *   silinir. (WEB-095) panel yan menüsünün daralma tercihi `components/shell/panel-collapse.ts` yalnız tek görünüm
 *   çerezini yazar (`koro_panel_menu=dar`, `panel-menu.ts`; kişisel veri ve kimlik yok). (WEB-152) Instagram onayına
 *   giden kulüp `features/instagram/pending-club.ts` yalnız `sessionStorage`'da kulübün org kimliği, dönüşte silinir.
 *   Etkinlikten hesap açılışında `features/auth/pending-registration.ts` yalnız etkinlik UUID'sini doğrulama yollarına
 *   30 dakikalığına yazar, başarıda siler (`pending-registration.test.ts`). (WEB-183) tema tercihi
 *   `features/theme/theme-provider.tsx` yalnız `koro_tema=beyaz|gece` görünüm çerezini yazar (`theme.ts`; kişisel veri yok). (WEB-223) tamamlanamayan çıkış
 *   `features/auth/logout.ts` yalnız `sessionStorage`'da nedeni (`network|server`). Arayüz kodu (`features/`,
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

/** Tarayıcı deposu yasağının istisnaları (WEB-028 sepet, WEB-058 web push kaydı, WEB-152 onaya giden kulüp, WEB-223 yarım kalan çıkış). */
const CART_STORE = 'features/purchases/cart/state.ts';
const WEB_PUSH_STORE = 'features/web-push/store.ts';
const INSTAGRAM_CLUB_STORE = 'features/instagram/pending-club.ts';
const LOGOUT_STORE = 'features/auth/logout.ts';
const PANEL_MENU_STORE = 'components/shell/panel-collapse.ts';
const REGISTRATION_STORE = 'features/auth/pending-registration.ts';
const THEME_STORE = 'features/theme/theme-provider.tsx';

const ui = (path: string) => /^(features|components)\//.test(path);

describe('istemcide sır yok', () => {
  it('sır/kod taşıyan uçlar mutation hook’uyla çağrılmaz', () => {
    expect(
      offenders(
        /\buse(EnrollTotp|ConfirmTotp|StartTotpChange|ConfirmTotpChange|DisableTotp|RegenerateRecoveryCodes|VerifyMfa)\b/,
      ),
    ).toEqual([]);
    // SMS (WEB-063): numara, kod ve kanıt taşıyan uçlar; girişin ikinci adımı da.
    expect(
      offenders(
        /\buse(StartPhoneVerification|ConfirmPhoneVerification|RemoveMyPhone|EnableSmsMfa|DisableSmsMfa|SendMfaLoginSms|CompleteMfaLogin|ConfirmPasswordResetSms|VerifyPasswordResetSmsCode|CompletePasswordResetSms|SendPhoneChangeCode|EnableSmsPasswordReset|DisableSmsPasswordReset|RevokeMySession|RevokeMyOtherSessions|ChangeMyPassword|RequestEmailChange)\b/,
      ),
    ).toEqual([]);
    // SMS ile parola sıfırlamanın belirteci (BE-240, WEB-127): `reset_token` yalnız sıfırlama ekranında, yalnız
    // doğrulama yanıtından okunur ve yalnız tamamlama gövdesine yazılır (bileşen durumu; adres, çerez, depo, form değeri
    // yok). Tek adımlı `confirmPasswordResetSms` (deprecated) artık çağrılmaz.
    const RESET = 'features/auth/components/password-reset.tsx';
    expect(offenders(/\breset_token\b/)).toEqual([RESET]);
    const reset = files
      .find(({ path }) => path === RESET)!
      .text.replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    expect(reset.match(/\breset_token\b/g)).toHaveLength(2);
    expect(reset).toMatch(/onVerified\(grant\.reset_token\)/);
    expect(reset).toMatch(
      /completePasswordResetSms\(\{ reset_token: resetToken, new_password \}\)/,
    );
    expect(offenders(/\b(verifyPasswordResetSmsCode|completePasswordResetSms)\(/)).toEqual([RESET]);
    expect(offenders(/\bconfirmPasswordResetSms\b/)).toEqual([]);
    // SMS ile parola sıfırlama tercihi (BE-186, WEB-074) yalnız sahibinin güvenlik ayarlarında okunur: giriş öncesi
    // ekran, yönetim, adres, log, analitik yok.
    expect(offenders(/\bsms_reset_/).sort()).toEqual([
      'features/security/components/phone-section.tsx',
      'features/security/components/sms-reset.tsx',
    ]);
    // Davet belirteci (WEB-034, WEB-129): yalnız ham istekle ve yalnız davet sayfasından gönderilir.
    expect(offenders(/\buse(Accept|Preview)OrgInvitation\b/)).toEqual([]);
    expect(offenders(/\b(accept|preview)OrgInvitation\(/)).toEqual([
      'features/invitations/components/invitation-accept.tsx',
    ]);
    // Instagram onay kodu ve onay adresi (WEB-152): yalnız ham istekle, yalnız kendi bileşenlerinden.
    expect(offenders(/\buse(Start|Complete)ClubInstagramConnection\b/)).toEqual([]);
    expect(offenders(/\bcompleteClubInstagramConnection\(/)).toEqual([
      'features/instagram/components/instagram-return.tsx',
    ]);
    expect(offenders(/\bauthorize_url\b/)).toEqual([
      'features/instagram/components/instagram-connection.tsx',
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

  it('tarayıcı deposu ve konsol kullanılmaz (istisnalar: sepet, Instagram dönüşü, web push, menü, tema, etkinlik dönüşü ve yarım kalan çıkış)', () => {
    expect(
      offenders(
        /\b(localStorage|sessionStorage|indexedDB|document\.cookie)\b/,
        (path) =>
          ![
            CART_STORE,
            WEB_PUSH_STORE,
            PANEL_MENU_STORE,
            INSTAGRAM_CLUB_STORE,
            REGISTRATION_STORE,
            THEME_STORE,
            LOGOUT_STORE,
          ].includes(path),
      ),
    ).toEqual([]);
    expect(offenders(/\bindexedDB\b/)).toEqual([]);
    expect(offenders(/\bdocument\.cookie\b/).sort()).toEqual([
      PANEL_MENU_STORE,
      REGISTRATION_STORE,
      THEME_STORE,
    ]);
    // Üçü de yalnız `lib/site-cookie.ts`'in ürettiği satırları yazar: sabit ad, `Secure` ve önek orada (WEB-223).
    const registration = files.find(({ path }) => path === REGISTRATION_STORE)!.text;
    expect(registration.match(/document\.cookie =/g)).toHaveLength(1);
    expect(registration).toContain("const COOKIE = secureCookie('koro_kayit_etkinligi')");
    expect(registration).toContain(
      'const value = eventId && isUuid(eventId) ? eventId : undefined',
    );
    expect(registration).toContain(
      'siteCookieLines(COOKIE, value, { secure, maxAge: MAX_AGE, path })',
    );
    expect(registration).toContain('for (const line of lines) document.cookie = line');
    // Menü çerezi yalnız görünüm tercihini yazar: tek ad, sabit değer.
    const menu = files.find(({ path }) => path === PANEL_MENU_STORE)!.text;
    expect(menu.match(/document\.cookie =/g)).toHaveLength(1);
    expect(menu).toContain(
      'for (const line of panelMenuCookies(collapsed, isHttps())) document.cookie = line',
    );
    const menuCookie = files.find(({ path }) => path === 'components/shell/panel-menu.ts')!.text;
    expect(menuCookie).toMatch(/PANEL_MENU_COOKIE = hostCookie\('koro_panel_menu'\)/);
    expect(menuCookie).toMatch(/const NARROW = 'dar'/);
    // Tema çerezi yalnız görünüm tercihini yazar: satır `theme.ts`'te sabit ad + `beyaz|gece` (WEB-183).
    const theme = files.find(({ path }) => path === THEME_STORE)!.text;
    expect(theme.match(/document\.cookie =/g)).toHaveLength(1);
    expect(theme).toContain(
      'for (const line of themeCookies(choice, isHttps())) document.cookie = line',
    );
    expect(offenders(/\bsessionStorage\b/).sort()).toEqual([
      LOGOUT_STORE,
      INSTAGRAM_CLUB_STORE,
      CART_STORE,
    ]);
    expect(offenders(/\blocalStorage\b/)).toEqual([WEB_PUSH_STORE]);
    expect(offenders(/\bconsole\.(log|info|debug|warn|error)\b/, ui)).toEqual([]);
  });

  it('otpauth URI’si ve bilet yükü yalnız QR bileşenine verilir (bağlantı/metin değil)', () => {
    // Kurulum ve uygulama değiştirme (WEB-221) aynı adımı çizer: sır yalnız orada QR'a ve elle giriş metnine gider.
    const STEP = 'features/security/components/authenticator-step.tsx';
    expect(offenders(/otpauth_uri/)).toEqual([STEP]);
    expect(offenders(/secret_base32/)).toEqual([STEP]);
    expect(offenders(/qr_payload/)).toEqual(['features/my-events/components/ticket-client.tsx']);
    const mfa = files.find((f) => f.path === STEP)!.text;
    expect(mfa).toMatch(/<QrCode value=\{secret\.uri\}/);
    expect(mfa.match(/secret\.uri/g)).toHaveLength(1);
    // Bilet koçanı (240 px) ve tam ekran penceresi (320 px): iki yer, ikisi de yalnız QR değeri (WEB-110).
    const ticket = files.find((f) => f.path.endsWith('ticket-client.tsx'))!.text;
    expect(ticket.match(/\.qr_payload/g)).toHaveLength(2);
    expect(ticket.match(/<QrCode\s+value=\{ticket\.qr_payload\}/g)).toHaveLength(2);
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
