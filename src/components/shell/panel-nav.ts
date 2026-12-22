import type { PanelIconName } from './panel-icons';

/**
 * Panel kabuğunun gezinme verisi (07 §3.3–3.4; WEB-095): yönetim paneli ve kurum panelleri (WEB-096) aynı kabuğu
 * (`PanelShell`) bu yapıyla doldurur. Saf ve serileşebilir: sunucu bileşeni rol ipucuna göre süzer ve çevirir, istemci
 * kabuğu yalnız çizer. Yetki kararı değildir; her sayfa Go'nun cevabını çizer.
 *
 * - **Öğe** (`PanelNavItem`): yan menüde bir satır. İkon adı (`PANEL_ICONS`), isteğe bağlı sayaç (kuyruk) ve sekmeler.
 * - **Sekme** (`PanelNavTab`): Faz A'da öğenin altında toplanan eski rotalar; sayfa başlığının altında `LinkTabs` şeridi olur.
 *   Öğenin adresi ilk görünen sekmenin adresidir.
 * - **Eşleşme:** adres önek olarak eşleşir (`/admin/kullanicilar` → `/admin/kullanicilar/<id>`). Bağlantıdaki sorgu
 *   (`?vergi-incelemesi=1`) geçerli adreste de olmalıdır; sorgulu bağlantı aynı yoldaki sorgusuzdan önce gelir.
 *   `match`: bağlantının adresinden başka, öğeyi etkin yapan yol önekleri (sekmesi olmayan alt rotalar).
 */
export type PanelNavLink = {
  key: string;
  href: string;
  label: string;
  match?: readonly string[];
  /** Yalnız adresin kendisi (alt yollar değil): panelin kök sayfası ("Genel bakış") her yolun önekidir. */
  exact?: boolean;
};

export type PanelNavTab = PanelNavLink & {
  /** Bölünmüş görünüm (liste + kayıt): kaydın alt sayfası da sekme sayfasıdır; başlık ve şerit yerinde kalır. */
  split?: boolean;
};

export type PanelNavCount = {
  value: number;
  /** Eşik aşıldı: sayaç `destructive` renginde (07 §3.4). */
  alert?: boolean;
  /** Sayının ne saydığı; yalnız ekran okuyucuya ("3 talep seni bekliyor"). Verilmezse yalın sayı okunur. */
  label?: string;
};

export type PanelNavItem = PanelNavLink & {
  icon: PanelIconName;
  /** Aynı hedefe giden görünür sekmenin komut aramasındaki ek adları. */
  aliases?: string[];
  count?: PanelNavCount;
  /** Dar menüde de görünen askı işareti. Erişilebilir adı label içerir. */
  suspended?: boolean;
  /** Bölüm başlığı (`PanelSectionHeading`): label'dan farklıysa (askı eki olmadan öğenin adı). */
  title?: string;
  tabs?: readonly PanelNavTab[];
  /** Menüde ve sekme şeridinde görünmeyen, öğeye ait sayfalar (şirket sepeti): konumda adıyla yazılır, öğe etkin olur. */
  pages?: readonly PanelNavLink[];
  /**
   * Bölüm şeridi çizilmeyen alt sayfaların yol önekleri: oluşturma formu ("Duyuru yaz") ve kendi başlığı ile şeridi
   * olan kayıt (etkinlik yönetimi). Öteki ayrıntı sayfalarında şerit görünür (`detailTab`).
   */
  standalone?: readonly string[];
};

export type PanelNavGroup = {
  key: string;
  /** Simge varsa açılır grup, yoksa düz başlık. Genel bakış başlıksızdır. */
  label?: string;
  icon?: PanelIconName;
  items: readonly PanelNavItem[];
};

export type PanelNav = {
  groups: readonly PanelNavGroup[];
  /** Gruplu yönetim menüsünde üst çubuk ve rolün görevlerini de içeren sayfa listesi. */
  grouped?: { homeTitle: string; search: string; pages: PanelCommandEntry[] };
  /** Menünün altında, kullanıcı menüsünün üstünde duran öğeler (Denetim kaydı, Ayarlar). */
  footer?: readonly PanelNavItem[];
};

export type PanelLocation = { item: PanelNavItem; tab?: PanelNavTab };

/** Geçerli adres: yol (dil öneksiz) ve sorgu. */
export type NavUrl = { pathname: string; search: { get(name: string): string | null } };
type Url = NavUrl;

function splitHref(href: string): { path: string; query: URLSearchParams } {
  const at = href.indexOf('?');
  return at < 0
    ? { path: href, query: new URLSearchParams() }
    : { path: href.slice(0, at), query: new URLSearchParams(href.slice(at + 1)) };
}

function pathMatches(pathname: string, path: string): boolean {
  return pathname === path || pathname.startsWith(`${path}/`);
}

/**
 * Bağlantının geçerli adrese uyma puanı (büyük olan kazanır; `-1` uymaz): yol uzunluğu, sorgulu bağlantıya yarım puan
 * fazladan. Böylece en uzun önek ve aynı yolda sorgusu tutan bağlantı seçilir.
 */
export function linkScore(url: Url, href: string, exact = false): number {
  const { path, query } = splitHref(href);
  if (exact ? url.pathname !== path : !pathMatches(url.pathname, path)) return -1;
  for (const [name, value] of query) if (url.search.get(name) !== value) return -1;
  return path.length + ([...query.keys()].length > 0 ? 0.5 : 0);
}

function bestScore(url: Url, link: PanelNavLink): number {
  return Math.max(
    linkScore(url, link.href, link.exact),
    ...(link.match ?? []).map((p) => linkScore(url, p)),
  );
}

/** Menünün bütün öğeleri, sırasıyla (gruplar sonra alt öğeler). */
export function navItems(nav: PanelNav): PanelNavItem[] {
  return [...nav.groups.flatMap((g) => g.items), ...(nav.footer ?? [])];
}

/** Geçerli adresin menüdeki yeri: en iyi uyan öğe ve (varsa) sekmesi. Hiçbiri uymazsa `undefined`. */
export function locate(nav: PanelNav, url: Url): PanelLocation | undefined {
  let best: { score: number; location: PanelLocation } | undefined;
  for (const item of navItems(nav)) {
    // Sekmeler önce: eşit puanda sekme kazanır (öğenin adresi ilk sekmeninkiyle aynıdır).
    const candidates: { link: PanelNavLink; tab?: PanelNavTab }[] = [
      ...[...(item.tabs ?? []), ...(item.pages ?? [])].map((tab) => ({ link: tab, tab })),
      { link: item },
    ];
    for (const { link, tab } of candidates) {
      const score = bestScore(url, link);
      if (score >= 0 && (!best || score > best.score)) {
        best = { score, location: { item, ...(tab ? { tab } : {}) } };
      }
    }
  }
  return best?.location;
}

/** Bağlantı geçerli sayfanın kendisi mi (yol ve sorgusu tam tutar): `aria-current="page"` için. */
export function isCurrentPage(url: Url, href: string): boolean {
  return url.pathname === splitHref(href).path && linkScore(url, href) >= 0;
}

/**
 * Konum bir sekme sayfasının kendisiyse o sekme (alt ayrıntı sayfasında, ör. `/siparisler/<id>`, yok). Seçili sekme
 * `locate`'in seçtiğidir: aynı yolda sorgulu sekme ("Bekleyen" = `uyeler?durum=pending`) sorgusuzdan önce gelir.
 * Sekmenin `match` yolu da sekme sayfasıdır (Haklar'ın Kullanım görünümü); bölünmüş görünümde (`split`) kaydın
 * sayfası da.
 */
export function pageTab(url: Url, location: PanelLocation | undefined): PanelNavTab | undefined {
  const tab = sectionTab(location);
  if (!tab) return undefined;
  return tab.split || isCurrentPage(url, tab.href) || (tab.match ?? []).includes(url.pathname)
    ? tab
    : undefined;
}

/** Konum bir sekmenin altındaki ayrıntı sayfasıysa (`/siparisler/<id>`) o sekme; `standalone` yollarda yok. */
export function detailTab(url: Url, location: PanelLocation | undefined): PanelNavTab | undefined {
  const tab = sectionTab(location);
  if (!tab || pageTab(url, location)) return undefined;
  return location!.item.standalone?.some((path) => pathMatches(url.pathname, path))
    ? undefined
    : tab;
}

/** Konumun şeritte görünen sekmesi (tek sekmeli öğede ve `pages` sayfasında yok). */
function sectionTab(location: PanelLocation | undefined): PanelNavTab | undefined {
  const tabs = location?.item.tabs ?? [];
  return tabs.length > 1 ? tabs.find((tab) => tab === location?.tab) : undefined;
}

/** Yan menü bağlantısının `aria-current`'ı: sayfanın kendisi `page`, bölümün alt sayfası `true`. */
export function itemCurrent(
  url: Url,
  item: PanelNavItem,
  location: PanelLocation | undefined,
): 'page' | 'true' | undefined {
  if (location?.item.key !== item.key) return undefined;
  return isCurrentPage(url, item.href) ? 'page' : 'true';
}

/** Komut paletinin girdisi (⌘K): sayfa ya da eylem; `hint` öğenin adı (sekmede). */
export type PanelCommandEntry = PanelNavLink & {
  icon?: PanelIconName;
  hint?: string;
  aliases?: string[];
};

/** Komut paleti için menüden komut listesi: öğeler, sonra öğe adresinden farklı sekmeler (öğenin adı ipucu ve anahtar sözcük). */
export function pageCommands(nav: PanelNav): PanelCommandEntry[] {
  if (nav.grouped) return nav.grouped.pages;
  return navItems(nav).flatMap((item) => [
    {
      key: item.key,
      href: item.href,
      label: item.label,
      icon: item.icon,
      ...(item.aliases ? { aliases: item.aliases } : {}),
    },
    ...(item.tabs ?? [])
      .filter((tab) => tab.href !== item.href)
      .map((tab) => ({
        key: `${item.key}.${tab.key}`,
        href: tab.href,
        label: tab.label,
        icon: item.icon,
        hint: item.label,
      })),
  ]);
}
