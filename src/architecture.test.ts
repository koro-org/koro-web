import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * Mimari kuralların kaynak taraması (AGENTS.md "Mimari"):
 * - Next oturum cookie'sini okumaz/çözmez: oturum modülünü yalnız proxy (iyimser yönlendirme) ve sunucu istemcisi
 *   (Go'ya iletme) kullanır; `next/headers`'tan `cookies()` yok. Çerez başlığını bunlardan başka yalnız iki görünüm
 *   tercihinin okuyucusu okur: tema (`features/theme/server.ts`, WEB-183; yalnız `koro_tema`) ve panelin yan menüsü
 *   (`components/shell/panel-menu-server.ts`, WEB-214; yalnız `koro_panel_menu`).
 * - Kişisel veri "use cache"e girmez: önbellek yönergesi taşıyan dosya kimlikli çağrı yapamaz.
 * - İmzalı kısa ömürlü görsel adresi (`logo_url`, `cover_url`) hiç okunmaz; görsel yalnız kalıcı public medya
 *   adresinden ve tek bileşenden (`PublicImage`, düz `<img>`; BE-120).
 * - Form alanları adrese düşmez (WEB-051): `<form>` yalnız `ClientForm`'da (`method="post"`, gönder düğmesi
 *   hidrasyona kadar kapalı) ve izin listesindeki sunucu tarafı GET süzgeçlerinde (`method="get"` açık yazılır, kişisel
 *   ya da gizli alan yok).
 * - Org panelleri (WEB-010) kişisel veriyi (üye listesi, üye kartı, kayıt yanıtları, özel nitelikli yanıtlar, davet
 *   e-postaları, okutmalar, dışa aktarma adresleri) önbelleğe koymaz: panel kodunda "use cache" ve Orval TanStack
 *   hook'u yok (ham istek fonksiyonu; sunucu okuması `serverFetch` no-store).
 */
const root = fileURLToPath(new URL('.', import.meta.url));

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'generated' ? [] : sources(path);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const files = sources(root).map((path) => ({
  path: relative(root, path),
  text: readFileSync(path, 'utf8'),
}));

describe('mimari', () => {
  it('oturum cookie modülünü yalnız proxy ve sunucu istemcisi kullanır', () => {
    const users = files
      .filter(({ text }) =>
        /from ['"](\.\.?\/)+(lib\/)?session['"]|from ['"]@\/lib\/session['"]/.test(text),
      )
      .map(({ path }) => path)
      .sort();
    expect(users).toEqual(['lib/api/server.ts', 'proxy.ts']);
  });

  it('cookie okuyan Next API’si (cookies()) kullanılmaz', () => {
    const offenders = files
      .filter(({ text }) =>
        /import\s*{[^}]*\bcookies\b[^}]*}\s*from\s*['"]next\/headers['"]/.test(text),
      )
      .map(({ path }) => path);
    expect(offenders).toEqual([]);
  });

  it('istek çerez başlığını yalnız proxy, sunucu istemcisi ve görünüm tercihleri okur (WEB-183, WEB-214)', () => {
    const offenders = files
      .filter(({ text }) => /\.get\(\s*['"]cookie['"]\s*\)/.test(text))
      .map(({ path }) => path)
      .sort();
    expect(offenders).toEqual([
      'components/shell/panel-menu-server.ts',
      'features/theme/server.ts',
      'lib/api/server.ts',
      'proxy.ts',
    ]);
    // Tema okuyucu çerez başlığını yalnız `parseThemeCookie`'ye verir (yalnız `koro_tema`).
    const theme = files.find(({ path }) => path === 'features/theme/server.ts')!.text;
    expect(theme).toContain("parseThemeCookie((await headers()).get('cookie'))");
    const menu = files.find(({ path }) => path === 'components/shell/panel-menu-server.ts')!.text;
    expect(menu).toContain("parsePanelMenuCookie((await headers()).get('cookie'))");
  });

  it('"use cache" yönergeli dosyalar kimlikli çağrı yapmaz', () => {
    const directive = /^\s*['"]use cache(?::\s*[\w-]+)?['"];?\s*$/m;
    const personal = /\bserverFetch\b|\bgetCurrentUser\b|next\/headers|features\/auth\/server/;
    const offenders = files
      .filter(({ text }) => directive.test(text) && personal.test(text))
      .map(({ path }) => path);
    expect(offenders).toEqual([]);
  });

  it('org panelleri kişisel veriyi önbelleğe koymaz: "use cache" ve Orval hook’u yok', () => {
    const panel =
      /^(features\/(org|club|members|events-manage|form-builder|checkin)|app\/\[locale\]\/\(org\))\//;
    const directive = /^\s*['"]use cache(?::\s*[\w-]+)?['"];?\s*$/m;
    const hook =
      /import\s*(type\s*)?{[^}]*\buse[A-Z]\w*[^}]*}\s*from\s*['"]@\/lib\/api\/generated\/endpoints\//;
    const scanned = files.filter(({ path }) => panel.test(path));
    expect(scanned.length).toBeGreaterThan(20);
    const offenders = scanned
      .filter(({ text }) => directive.test(text) || hook.test(text))
      .map(({ path }) => path);
    expect(offenders).toEqual([]);
  });

  it('panel sayfası h1’i ve sekme şeridini kendisi çizmez: PanelBaslik (WEB-193)', () => {
    // Başlık ve sekmelerin yeri her sayfada ve her hâlde (dolu, erişim yok, hata, yükleniyor) aynı kalsın.
    // Kabuk dışındaki seçici ve kayıt sayfaları `features/` altında kendi başlığını çizer.
    const pages = files.filter(({ path }) => /^app\/\[locale\]\/\((org|admin)\)\//.test(path));
    expect(pages.length).toBeGreaterThan(150);
    expect(pages.filter(({ text }) => /<h1\b/.test(text)).map(({ path }) => path)).toEqual([]);
    // Genel hata sayfası (`RouteError`) panelde başlığı ve sekmeleri düşürürdü.
    const boundaries = pages.filter(({ path }) =>
      /\[org\]\/error\.tsx$|\(admin\)\/error\.tsx$/.test(path),
    );
    expect(boundaries.length).toBeGreaterThanOrEqual(4);
    expect(boundaries.filter(({ text }) => !text.includes('PanelRotaHatasi'))).toEqual([]);
  });

  it('formlar adrese düşmez: <form> yalnız ClientForm’da ve bilinçli GET süzgeçlerinde (WEB-051)', () => {
    const code = (text: string) =>
      text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    // JS'siz de çalışan sunucu bileşeni süzgeçleri: parametreleri Türkçe ve kişisel olmayan (ad/enum/tarih).
    const getFilters = [
      'app/[locale]/(admin)/admin/katalog/beceriler/page.tsx',
      'app/[locale]/(admin)/admin/kuruluslar/page.tsx',
      'app/[locale]/(admin)/admin/kvkk/imha-kayitlari/page.tsx',
      'app/[locale]/(admin)/admin/universiteler/page.tsx',
      // Herkese açık listelerin filtre çubuğu (WEB-097; eski `features/public/components/list-filter-form.tsx`).
      'components/koro/filter-bar.tsx',
      // Filtre çubuğunun "Filtre" penceresi: kendi GET formu (WEB-109; içerik `<body>`'ye taşınır).
      'components/koro/filter-sheet.tsx',
      // 404 kutusunun araması → `/etkinlikler` (WEB-107).
      'components/koro/hata-aramasi.tsx',
      'components/shell/site-search.tsx',
      'features/audit/server/org-audit.tsx',
      // Şirket paneli etkinlik takvimi: üniversite, kategori, kulüp adı, şehir, biçim (WEB-186; herkese açık ölçütler).
      'features/company/calendar/components/calendar-filter.tsx',
      // Şirket paneli Sonuçlar: yalnız dönem (WEB-169; `donem=7|30|90`).
      'features/company/insights/results-period.tsx',
      // Şirketin izleme kayıtları: sorumlu (ben/sahipsiz), adım (gecikmiş/bugün/hafta), aşama, sıra (WEB-187; kod).
      'features/company/pipeline/components/pipeline-filter.tsx',
      // Ana sayfanın arama kutusu ve üniversite seçicisi → `/etkinlikler` (WEB-098).
      'features/home/components/home-search.tsx',
      // Şirketin faturaları: yön, tür, durum (WEB-114; Go enum değerleri).
      'features/invoices/components/company-invoice-filter.tsx',
      // Kulüp, üniversite ve şirket listelerinin süzgeci (WEB-112; kulüp ve üniversitede tek satır seçici, WEB-172).
      'features/public/components/liste-filtresi.tsx',
      // Paket kataloğunun süzgeci (WEB-114; arama, kategori, fiyat üst sınırı, üniversite, sıralama).
      'features/purchases/components/offering-filter.tsx',
      'features/stats/components/parts.tsx',
    ];
    const forms = files.flatMap(({ path, text }) =>
      [...code(text).matchAll(/<form\b([^>]*)>/g)].map((m) => ({ path, attrs: m[1] ?? '' })),
    );
    expect(forms.length).toBeGreaterThan(getFilters.length);
    const posts = forms
      .filter(({ attrs }) => /\bmethod="post"/.test(attrs))
      .map(({ path }) => path);
    expect(posts).toEqual(['components/forms/client-form.tsx']);
    const others = forms.filter(({ attrs }) => !/\bmethod="post"/.test(attrs));
    expect(others.filter(({ attrs }) => !/\bmethod="get"/.test(attrs))).toEqual([]);
    expect(others.map(({ path }) => path).sort()).toEqual(getFilters);
    for (const path of getFilters) {
      const text = files.find((f) => f.path === path)!.text;
      expect(text, path).not.toMatch(/^['"]use client['"]/m);
      expect(text, path).not.toMatch(
        /type="(password|email|tel)"|autoComplete="(current-password|new-password|one-time-code|email|tel)"/,
      );
    }
    // Gönder düğmesi yalnız ClientSubmitButton (hidrasyon kapısı) ve GET süzgeçlerinde yazılır.
    // Süzgecin ortak "Uygula" düğmesi (WEB-195) onu çizen dosyada sayılır: kendisi de yalnız süzgeçlerde kullanılır.
    const filterSubmit = 'components/koro/suzgec-gonder.tsx';
    const submits = files
      .filter(({ path }) => path !== filterSubmit)
      .filter(({ text }) => /type=\{?["']submit["']\}?|<Suzgec(Metin)?Gonder\b/.test(code(text)))
      .map(({ path }) => path)
      .sort();
    expect(submits).toEqual(['components/forms/client-form.tsx', ...getFilters].sort());
  });

  it('imzalı görsel adresleri okunmaz; <img> yalnız PublicImage’da', () => {
    const code = (text: string) =>
      text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const signed = files
      .filter(({ path }) => !path.startsWith('test/'))
      .filter(({ text }) => /\b(logo_url|cover_url)\b/.test(code(text)))
      .map(({ path }) => path);
    // Tek istisna (WEB-068, BE-180): moderatör şikâyet edilen logoyu kanıt olarak açar. Önbelleksiz okuma, yalnız
    // bağlantı; <img> kuralı aşağıda onu da kapsar.
    expect(signed).toEqual(['features/admin/moderation/components/reported-org.tsx']);
    const images = files
      .filter(({ text }) => /<img\b|from ['"]next\/image['"]/.test(code(text)))
      .map(({ path }) => path);
    expect(images).toEqual(['features/public/components/public-image.tsx']);
  });

  it('panelde tek başına duran bağlantı LinkRow/LinkList’ten geçer: çıplak <p><Link> 24 px hedefi tutmaz (WEB-142)', () => {
    const panel =
      /^app\/\[locale\]\/\((admin|org)\)\/|^features\/(admin|org|company|company-students|contact-requests|discovery|entitlements|events-manage|invoices|members|offerings|outreach|payees|payouts|posts-manage|purchases|refund-requests|sales|segments|stats|university)\//;
    // Öznitelikte `=>` olabilir: bağlantının sonu `</Link>`, satırda başka metin yok.
    const bare = (tag: string) =>
      new RegExp(
        `<${tag}(?: className="[^"]*")?>\\s*<Link\\b(?:(?!</Link>)[\\s\\S])*</Link>\\s*</${tag}>`,
        'g',
      );
    const styled = /<Link\b(?:(?!<\/Link>)[\s\S])*?className=/;
    const offenders = files
      .filter(({ path }) => panel.test(path))
      .flatMap(({ path, text }) => {
        const rows = [...text.matchAll(bare('p'))].filter(([row]) => !styled.test(row));
        const lists = [...text.matchAll(/<ul(?: className="[^"]*")?>(?:(?!<\/ul>)[\s\S])*<\/ul>/g)]
          .map(([list]) => list)
          .filter((list) => {
            const items = [...list.matchAll(/<li\b/g)].length;
            const links = [...list.matchAll(bare('li'))].filter(([item]) => !styled.test(item));
            return items > 0 && links.length === items;
          });
        return Array(rows.length + lists.length).fill(path);
      });
    expect(offenders).toEqual([]);
  });

  it('satır içi <svg> yalnız istemci modülünde (WEB-122: SVG içi akış sarmalayıcısı CSP’ye takılır)', () => {
    // Sunucu bileşeninin `<svg>` çocuklarını React Flight uzun satırda ayrı satıra erteleyebilir (`$L…`); Fizz o
    // çocuğu `<svg aria-hidden="true" style="display:none">` sarmalayıcısıyla akıtır (HTML'deki `<div hidden>`'ın
    // SVG karşılığı, React'te sabit), satır içi stil nonce alamaz. İstemci modülündeki çizimi Fizz tek parça üretir.
    // Çocukları sunucudan gelen (`children` alan) istemci SVG'si de aynı riski taşır: çizimi modülün kendisi kurar.
    const code = (text: string) =>
      text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const exempt = [
      // Örnek görselin `data:` adresi için SVG dizgisi (React öğesi değil).
      'features/component-preview/koro-sample-data.ts',
      // `next/og` `ImageResponse` çizimi (PNG'ye döner, sayfaya akmaz).
      'features/pwa/icon.tsx',
    ];
    const svgFiles = files.filter(({ text }) => /<svg[\s>]/.test(code(text)));
    expect(svgFiles.length).toBeGreaterThan(exempt.length);
    const offenders = svgFiles
      .filter(({ path, text }) => !exempt.includes(path) && !/^['"]use client['"]/.test(text))
      .map(({ path }) => path);
    expect(offenders).toEqual([]);
  });
  it('loading.tsx altındaki generateMetadata Go’yu beklemez (WEB-185: belge isteğinde metadata blocking)', () => {
    // Belge isteği boş PPR kabuğunu atlar (`lib/html-limited-bots.ts`); metadata gövde akmadan çözülür. `loading.tsx`
    // altındaki sayfanın `generateMetadata`'sı Go'yu beklerse ilk yüklemede iskelet o kadar gecikir. Kural: başlık
    // yardımcıları (çeviri), ya da Go okumasız satır içi/yardımcı metadata. Yeni yardımcı önce aşağıdaki listeye girer.
    const appRoot = 'app/';
    const loadingDirs = new Set(
      files.filter(({ path }) => path.endsWith('/loading.tsx')).map(({ path }) => dirname(path)),
    );
    const underLoading = (path: string) => {
      for (let dir = dirname(path); dir.startsWith(appRoot); dir = dirname(dir)) {
        if (loadingDirs.has(dir)) return true;
      }
      return false;
    };
    const titleHelper =
      /export const generateMetadata = (orgTitle|adminTitle|companyTitle|titleMetadata|appTitle)\(/;
    // Go okuması yapmadığı doğrulanmış metadata yardımcıları.
    const staticDelegates = ['listPageMetadata'];
    // Bilinen istisna: metin sürümü Go'dan okunur (`loadCurrentNotice`, sayfa ile aynı istek). Yeni giriş ekleme.
    const exempt = [
      'app/[locale]/(public)/aydinlatma-metni/page.tsx',
      'app/[locale]/(public)/kullanim-kosullari/page.tsx',
    ];
    const goRead =
      /\b(serverFetch|publicFetch|anonymousFetch|fetch|load[A-Z]\w*)\s*\(|\bget(?!Translations\b|Formatter\b|Locale\b|Now\b)[A-Z]\w*\s*\(/;
    const pages = files.filter(
      ({ path, text }) =>
        path.endsWith('/page.tsx') && /generateMetadata/.test(text) && underLoading(path),
    );
    expect(pages.length).toBeGreaterThan(exempt.length);
    const offenders = pages
      .filter(({ path, text }) => {
        if (exempt.includes(path) || titleHelper.test(text)) return false;
        const delegate = /export const generateMetadata = \([^)]*\) =>\s*(\w+)\(/.exec(text)?.[1];
        if (delegate) return !staticDelegates.includes(delegate);
        const body = /export async function generateMetadata[\s\S]*?\n}\n/.exec(text)?.[0];
        return !body || goRead.test(body);
      })
      .map(({ path }) => path);
    expect(offenders).toEqual([]);
  });

  it('pencere yalnız odağı geri veren ortak bileşenlerden açılır (WEB-219)', () => {
    // Radix penceresi tetikleyicisizken odağı `body`'de bırakır; `ui/opener-focus.tsx` açan öğeye döndürür.
    const wrappers = files.filter(
      ({ text }) =>
        /from ['"](@radix-ui\/react-(alert-)?dialog|radix-ui)['"]/.test(text) ||
        /<dialog\b|\.showModal\(/.test(text.replace(/\/\*[\s\S]*?\*\//g, '')),
    );
    expect(wrappers.map(({ path }) => path).sort()).toEqual([
      'components/koro/koro-sheet.tsx',
      'components/ui/alert-dialog.tsx',
      'components/ui/dialog.tsx',
      'components/ui/sheet.tsx',
    ]);
    const offenders = wrappers.filter(
      ({ text }) =>
        !text.includes('<OpenerFocus open={props.open}>') ||
        !text.includes('onCloseAutoFocus={closeAutoFocus}'),
    );
    expect(offenders.map(({ path }) => path)).toEqual([]);
  });

  it('iskelet ya sayfanın <main>’idir ya da template.tsx’in kalıcı öğesindedir (WEB-199)', () => {
    // Akarken geçilen sayfa: kendi `<main>`'i olanı `globals.css` (`main ~ main`), `<main>`'i layout'ta olan bölümün
    // içeriğini `SegmentFrame` gizli tutar.
    const has = (path: string, part: RegExp) =>
      files.some((file) => file.path === path && part.test(file.text));
    const loading = files.filter(({ path }) => path.endsWith('/loading.tsx'));
    expect(loading.length).toBeGreaterThan(0);
    const offenders = loading.filter(({ path, text }) => {
      const parents: string[] = [];
      for (let dir = dirname(path); dir !== '.'; dir = dirname(dir)) parents.push(dir);
      return parents.some((dir) => has(`${dir}/layout.tsx`, /^\s+<main\b/m))
        ? !has(
            `${dirname(path)}/template.tsx`,
            /SegmentFrame as default } from '@\/components\/shell\/segment-frame'/,
          )
        : !/<(main|\w+Yukleniyor)\b/.test(text);
    });
    expect(offenders.map(({ path }) => path)).toEqual([]);
  });

  it('iskelet altındaki sayfa tek parça gelir: guard…Page ya da wholePage (WEB-220, WEB-225)', () => {
    // Yoksa JavaScript'siz okurda geç gelen bağlantı ve satırlar gizli kalır (`components/shell/arrive-whole.tsx`).
    const under = (path: string, dirs: ReadonlySet<string>) => {
      for (let dir = dirname(path); dir !== '.'; dir = dirname(dir)) if (dirs.has(dir)) return true;
      return false;
    };
    const loadingDirs = new Set(
      files.filter(({ path }) => path.endsWith('/loading.tsx')).map(({ path }) => dirname(path)),
    );
    const pages = files.filter(
      ({ path }) =>
        /^app\/\[locale\]\/\((app|org|admin|public)\)\/.*\/page\.tsx$/.test(path) &&
        under(path, loadingDirs),
    );
    expect(pages.length).toBeGreaterThan(40);
    const offenders = pages.filter(
      ({ text }) =>
        !/\bguard\w*Page\(|^export default wholePage\(Page\);$|\bredirect\(/m.test(text),
    );
    expect(offenders.map(({ path }) => path)).toEqual([]);
  });

  it('genel sayfanın içerik bölümü `LateSection` ile gelir; düz `<Suspense>` yalnız bu deliklerde (WEB-225)', () => {
    // Düz `<Suspense>`'in içeriği JavaScript'siz okurda görünmez, yedeği kalır. Oturuma göre değişen delikte istenen
    // budur (WEB-151). Ötekiler: ana sayfanın sayacı (ek bilgi) ve kaynaklar sayfasındaki iletişim bağlantısı.
    const PUBLIC =
      /^(app\/\[locale\]\/\(public\)|features\/(clubs|companies|disclosure|events|feed|follows|home|imported-events|legal|products|public|registration|sources|universities))\//;
    const plain = files.filter(
      ({ path, text }) =>
        PUBLIC.test(path) && /^\s*(\(?<Suspense|.*[>(]\s*<Suspense)\b/m.test(text),
    );
    expect(plain.map(({ path }) => path).sort()).toEqual([
      'features/clubs/components/club-profile.tsx',
      'features/feed/components/post-page-parts.tsx',
      'features/feed/components/post-viewer-actions.tsx',
      'features/follows/components/org-actions.tsx',
      'features/home/components/home-page.tsx',
      'features/public/components/public-header.tsx',
      'features/registration/components/online-join.tsx',
      'features/registration/components/registration-action.tsx',
      'features/sources/components/sources-page.tsx',
    ]);
  });

  it('iskeletin <main>’i aria-busy taşır: yüklenmiş sayfadan ayırt edilir (WEB-199)', () => {
    const skeletons = files.flatMap(({ path, text }) => {
      const parts = path.endsWith('/loading.tsx')
        ? [text]
        : text.split(/^export /m).filter((part) => /^(async )?function \w+Yukleniyor\b/.test(part));
      return [
        ...parts.flatMap((part) => [...part.matchAll(/<main\b[^>]*>/g)].map(([tag]) => tag)),
        ...[...text.matchAll(/fallback=\{\s*(<main\b[^>]*>)/g)].map(([, tag]) => tag!),
      ].map((tag) => ({ path, tag }));
    });
    expect(skeletons.length).toBeGreaterThan(0);
    expect(skeletons.filter(({ tag }) => !tag.includes('aria-busy="true"'))).toEqual([]);
  });
});
