/**
 * Rota grupları (teknik rapor §4.2). Bu liste yalnız **iyimser** yönlendirme içindir (proxy.ts): oturum
 * cookie'si yoksa giriş sayfasına gönderir. Cookie varsa bile geçerliliğine ve rolüne Go karar verir.
 */
export const PROTECTED_PREFIXES = [
  // (app): giriş yapmış kullanıcı
  '/panel',
  '/profil',
  '/mesajlar',
  '/duyurular',
  '/biletler',
  '/etkinliklerim',
  '/bildirimler',
  '/kuluplerim',
  '/ayarlar',
  // Bildirim/e-posta bağlantısı çözücüsü (WEB-061; route handler, `NOTIFICATION_OPEN_PATH`)
  '/bildirim-ac',
  // (org): organizasyon panelleri (WEB-010; `ORG_PANEL_PATHS` aşağıda)
  '/kulup',
  '/sirket',
  '/universite',
  // (admin)
  '/admin',
] as const;

export const LOGIN_PATH = '/giris';

// Kimlik sayfaları (`(auth)` grubu; noindex, robots'ta kapalı).
export const REGISTER_PATH = '/kayit';
export const VERIFY_EMAIL_PATH = '/dogrula';
export const VERIFY_EDU_PATH = '/dogrula/ogrenci';
export const CONFIRM_EMAIL_CHANGE_PATH = '/dogrula/eposta-degisikligi';
export const PASSWORD_RESET_PATH = '/sifre-sifirla';
/**
 * Org davetinin kabulü (WEB-034; bağlantı `/invitations/accept#token=…`). Oturumsuz da açılır (giriş sayfanın
 * içinde, belirteç URL parçasında kalır); korumalı önek değildir, arama motoruna kapalıdır.
 */
export const INVITATION_ACCEPT_PATH = '/davet';
/**
 * Kulübün Instagram hesabını bağlarken onaydan dönülen tek sabit adres (WEB-152; Go `INGEST_INSTAGRAM_REDIRECT_URL`,
 * harfi harfine). Oturumsuz da açılır (korumalı önek değil), arama motoruna kapalı, girişten dönüş hedefi olamaz;
 * sorgusunu proxy adres parçasına taşır (`features/instagram/return-address.ts`).
 */
export const INSTAGRAM_RETURN_PATH = '/instagram-baglantisi';
/**
 * Instagram veri silme talebinin herkese açık açıklaması (WEB-152; Go `INGEST_INSTAGRAM_DELETION_URL`, `?code=<onay
 * kodu>` Go'dan). Oturumsuz, arama motoruna kapalı; kodu proxy adres parçasına taşır.
 */
export const INSTAGRAM_DELETION_PATH = '/instagram-veri-silme';
/**
 * Go'nun 401'inden sonra, girişten önceki oturum denetimi (WEB-208; `app/[locale]/oturum-denetimi/route.ts`): oturum
 * açıksa sayfaya geri, kapanmışsa girişe.
 */
export const SESSION_CHECK_PATH = '/oturum-denetimi';
/** Proxy'nin sayfa isteğine yazdığı dil öneksiz adres (yol + sorgu; WEB-208). Go'ya iletilmez. */
export const PAGE_PATH_HEADER = 'x-koro-page-path';
/** Girişten sonra varsayılan hedef. */
export const HOME_AFTER_LOGIN = '/panel';

// Öğrenci paneli: profil, ayarlar, güvenlik, KVKK (`(app)` grubu; WEB-004).
export const DASHBOARD_PATH = HOME_AFTER_LOGIN;
export const PROFILE_PATH = '/profil';
export const CV_PATH = '/profil/cv';
export const EDU_VERIFICATION_PATH = '/profil/ogrenci-dogrulama';
/** Profilde "İlgi alanları" bölümü (BE-204, WEB-089): öneri bölümünün bağlantısı oraya atlar. */
export const INTERESTS_SECTION_ID = 'ilgi-alanlari';
export const INTERESTS_PATH = `${PROFILE_PATH}#${INTERESTS_SECTION_ID}`;
export const SETTINGS_PATH = '/ayarlar';
export const ACCOUNT_SETTINGS_PATH = '/ayarlar/hesap';
export const NOTIFICATION_SETTINGS_PATH = '/ayarlar/bildirimler';
export const PRIVACY_SETTINGS_PATH = '/ayarlar/gizlilik';
/**
 * Gizlilik sayfasının bölümleri (WEB-111, koro-design B26): rızalar ("İzinler") ve şirket erişimleri ayrı sayfa değil,
 * `/ayarlar/gizlilik` içinde çapalı bölümdür; eski `/ayarlar/izinler` ve `/ayarlar/erisim-izinleri` 308 ile buraya.
 */
export const CONSENTS_SECTION_ID = 'izinler';
export const ACCESS_GRANTS_SECTION_ID = 'sirket-erisimleri';
export const CONSENTS_PATH = `${PRIVACY_SETTINGS_PATH}#${CONSENTS_SECTION_ID}`;
export const SECURITY_PATH = '/ayarlar/guvenlik';
export const DATA_REQUESTS_PATH = '/ayarlar/kvkk';
export const ACCESS_GRANTS_PATH = `${PRIVACY_SETTINGS_PATH}#${ACCESS_GRANTS_SECTION_ID}`;
/** Yürürlükteki kullanım koşulları ve kabul durumu (Go `/me/terms`, BE-124; WEB-009). */
export const TERMS_PATH = '/ayarlar/kullanim-kosullari';

/**
 * Hesap › "Hesabımı kapat" (WEB-111): Kişisel veriler sayfası silme talebi seçili, form açık gelir. Sorguda yalnız tür
 * (kişisel veri değil).
 */
export const ERASURE_REQUEST_PARAM = 'talep';
export const ERASURE_REQUEST_VALUE = 'silme';
export const ERASURE_REQUEST_PATH = `${DATA_REQUESTS_PATH}?${ERASURE_REQUEST_PARAM}=${ERASURE_REQUEST_VALUE}`;

/** Veri talebinin ayrıntı sayfası (kimlik yolda; kişisel veri query string'e girmez). */
export function dataRequestPath(dsrId: string): string {
  return `${DATA_REQUESTS_PATH}/${encodeURIComponent(dsrId)}`;
}

/**
 * Öğrenci alanı (`(app)` grubu, WEB-005): biletler, bildirimler, akış, takip/üyelik, mesajlar. Kimlikler Go'nun
 * UUID'leridir (sayfa biçimi denetler); kişisel veri yol ya da sorgu dizgesinde taşınmaz.
 *
 * Biletler (koro-design B17–B18, WEB-110): kayıtların listesi (`?gecmis=1` Geçmiş sekmesi) ve kayıt ayrıntısı ile
 * bilet tek sayfa (`/biletler/<registration_id>`). Eski "Etkinliklerim" listesi ve kayıt/bilet sayfaları buraya 308
 * (`MOVED_PATHS`); kulüplerin etkinlikleri, görevli olunan etkinlikler ve oturumlu etkinlik görünümü eski kökte kalır.
 */
export const TICKETS_PATH = '/biletler';
export const ticketPath = (registrationId: string) => `${TICKETS_PATH}/${registrationId}`;
const MY_EVENTS_ROOT = '/etkinliklerim';
export const MY_CLUB_EVENTS_PATH = `${MY_EVENTS_ROOT}/kulupler`;
export const MY_STAFF_EVENTS_PATH = `${MY_EVENTS_ROOT}/gorevli`;
/** Oturumlu etkinlik görünümü (`university`/`members` görünürlüğü); `key` = `<event_id>-<slug>`. */
export const signedInEventPath = (key: string) => `${MY_EVENTS_ROOT}/etkinlik/${key}`;
export const NOTIFICATIONS_PATH = '/bildirimler';
/**
 * Org'lu uygulama yollarının oturumlu çözücüsü (WEB-061; `app/[locale]/bildirim-ac/[...yol]/route.ts`):
 * `/bildirim-ac/orgs/<org_id>/…` → okurun üyelik türüyle panel yolu, olmazsa `NOTIFICATIONS_PATH`. Go yolu olduğu gibi
 * eklenir (yalnız katalog biçimleri; kimlikler UUID, kişisel veri yok).
 */
export const NOTIFICATION_OPEN_PATH = '/bildirim-ac';
export const notificationOpenPath = (appPath: string) => `${NOTIFICATION_OPEN_PATH}${appPath}`;
export const FEED_PATH = '/duyurular';
export const SAVED_POSTS_PATH = `${FEED_PATH}/kaydedilenler`;
/** Akışımdan gizlediğim gönderiler (WEB-038, Q-35; `listMyHiddenPosts`): buradan geri alınır. Menü adı "Gizlenenler". */
export const HIDDEN_POSTS_PATH = `${FEED_PATH}/gizlenenler`;
/**
 * Oturumlu gönderi görünümü (WEB-035): anonim okumada görünmeyen gönderi (takipçilere, hedefli, tanıtım). Public
 * gönderi sayfası oturum cookie'si görünce buraya yönlendirir; görünürlük kararı Go'da.
 */
export const signedInPostPath = (postId: string) => `${FEED_PATH}/gonderi/${postId}`;
/**
 * Kulüplerim (WEB-111, koro-design B22): takip, üyelik, sessize alınan ve sahiplenme tek sayfanın sekmeleridir; her
 * sekme kendi yolu (kendi listesi ve imleci var; sekme bağlantısı imleci düşürür). Eski `/takip…` ve `/uyeliklerim…`
 * adresleri 308 ile buraya (`MOVED_PATHS`).
 */
export const MY_CLUBS_PATH = '/kuluplerim';
export const FOLLOWS_PATH = MY_CLUBS_PATH;
export const MEMBERSHIPS_PATH = `${MY_CLUBS_PATH}/uyelik`;
export const MUTES_PATH = `${MY_CLUBS_PATH}/sessize-alinan`;
export const CLUB_CLAIMS_PATH = `${MY_CLUBS_PATH}/sahiplenme`;
/** Kulüp sahiplenme başvurusu (WEB-034; `createClubClaim`): kulüp yolda değişmez org kimliğiyle (UUID). */
export const newClubClaimPath = (clubId: string) => `${CLUB_CLAIMS_PATH}/yeni/${clubId}`;
/**
 * Mesajlar (WEB-111, koro-design B20): tek gelen kutusu (bekleyen talepler + konuşmalar). Konuşma `/mesajlar/<id>`,
 * yanıt bekleyen ya da sonuçlanmış iletişim talebi `/mesajlar/talepler/<id>` (iki ayrı Go varlığı, ikisi de UUID; statik
 * `talepler` parçası `[konusma]`'dan önce eşleşir). Eski `/mesajlar/konusmalar[/<id>]` 308 ile buraya; eski talep adresi
 * `/mesajlar/<talep>` konuşma sayfasında talep olarak bulunursa talebe yönlenir.
 */
export const MESSAGES_PATH = '/mesajlar';
export const CONTACT_REQUESTS_PATH = `${MESSAGES_PATH}/talepler`;
export const contactRequestPath = (requestId: string) => `${CONTACT_REQUESTS_PATH}/${requestId}`;
export const conversationPath = (conversationId: string) => `${MESSAGES_PATH}/${conversationId}`;

/**
 * E-posta bağlantılarının yolları Go'nun istemci sözleşmesidir, değişmez (backend `internal/platform/applink`,
 * 04 §2.1): `<site><yol>#token=…`. Türkçe sayfalara geçici yönlendirme (next.config.ts `redirects`); tarayıcı
 * URL parçasını (`#token=…`) yönlendirmede korur. Org daveti `/invitations/accept` → `/davet` (WEB-034). Belirteçsiz
 * uygulama yolları (`/me/registrations/<id>` …) bildirim kataloğundan proxy'de yönlenir (`./app-links`, T-377).
 */
/**
 * Kaynaklar sayfası (07 Ç-15, WEB-094): toplanan etkinliklerin nereden geldiği, kaldırma isteği, kulüp sahiplenme ve
 * KoroBot (`#korobot`). Backend'in User-Agent adresi (`INGEST_BOT_INFO_URL` = `<site>/bot`) değişmez; `/bot` buraya
 * kalıcı (308) yönlenir (`MOVED_PATHS`).
 */
export const SOURCES_PATH = '/kaynaklar';
export const KOROBOT_ANCHOR = 'korobot';
export const BOT_INFO_PATH = '/bot';

export const EMAIL_LINK_REDIRECTS = [
  { source: '/auth/verify-email', destination: VERIFY_EMAIL_PATH },
  { source: '/auth/reset-password', destination: PASSWORD_RESET_PATH },
  { source: '/auth/verify-edu', destination: VERIFY_EDU_PATH },
  { source: '/auth/confirm-email-change', destination: CONFIRM_EMAIL_CHANGE_PATH },
  { source: '/invitations/accept', destination: INVITATION_ACCEPT_PATH },
] as const;

/**
 * Ticari e-postanın abonelikten çıkma bağlantısı (WEB-037, Q-34): Go `<CONSENT_UNSUBSCRIBE_BASE_URL>/<belirteç>`
 * üretir, taban `https://<site>/abonelikten-cik`. Oturumsuz, dizine kapalı; aynı yoldaki RFC 8058 POST'u proxy
 * route handler'a yeniden yazar (`features/unsubscribe/link.ts`).
 */
export const UNSUBSCRIBE_PATH = '/abonelikten-cik';

/**
 * Arama motoruna kapalı kimlik yolları (robots.ts). `/auth` ve `/invitations` e-posta bağlantısı yönlendirmeleridir.
 * Girişten sonra dönüş hedefi olamazlar (`safeNextPath`).
 */
export const AUTH_PATHS = [
  LOGIN_PATH,
  REGISTER_PATH,
  VERIFY_EMAIL_PATH,
  PASSWORD_RESET_PATH,
  INVITATION_ACCEPT_PATH,
  INSTAGRAM_RETURN_PATH,
  SESSION_CHECK_PATH,
  '/auth',
  '/invitations',
] as const;

function underAny(pathname: string, prefixes: readonly string[]): boolean {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Öneksiz (dil öneki atılmış) yol korumalı bir gruba mı ait? `/kulupler/x` (public) `/kulup` ile eşleşmez. */
export function isProtectedPath(pathname: string): boolean {
  return underAny(pathname, PROTECTED_PREFIXES);
}

/**
 * Girişten sonra dönülecek yol (`?next=`). Açık yönlendirmeyi engeller: yalnız `/` ile başlayan, `//` ya da
 * `/\\` olmayan, şema/denetim karakteri/ters bölü içermeyen göreli yollar. Yol ayrıca URL olarak çözülür:
 * normalleşmiş hâli (`/.//x`, `/%2e%2e//x` → `//x`) yine origin dışını göstermemeli. Kimlik sayfaları (döngü) ve
 * `/api` hedef olamaz. Aksi hâlde `fallback`.
 */
export function safeNextPath(
  value: string | null | undefined,
  fallback = HOME_AFTER_LOGIN,
): string {
  if (!value || value.length > 512) return fallback;
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return fallback;
  const base = 'http://koro.invalid';
  let url: URL;
  try {
    url = new URL(value, base);
  } catch {
    return fallback;
  }
  if (url.origin !== base || url.pathname.startsWith('//')) return fallback;
  if (underAny(url.pathname, [...AUTH_PATHS, '/api'])) return fallback;
  return `${url.pathname}${url.search}${url.hash}`;
}

/**
 * Organizasyon panelleri (`(org)` grubu, WEB-010). Panel kökü org türüne göre; seçili org yolda **değişmez org
 * kimliğiyle** (UUID) taşınır: slug ad değişince değişebilir, Go'nun yönetim uçları zaten `org_id` alır (slug → kimlik
 * için ek okuma yok) ve panel adresleri dizine girmez (noindex; SEO'ya slug gerekmez). Etkinlik de kimliğiyle. Kimlik
 * biçimi sayfa başında denetlenir (`isUuid`); kişisel veri yol ya da sorgu dizgesinde taşınmaz.
 */
export const CLUB_PANEL_PATH = '/kulup';
export const COMPANY_PANEL_PATH = '/sirket';
export const UNIVERSITY_PANEL_PATH = '/universite';
/**
 * Şirket kaydı (WEB-036, Q-33: herkese açık + platform admin onayı). Statik `yeni` bölümü `[org]`'dan önce eşleşir;
 * org kimliği UUID olduğundan çakışmaz.
 */
export const COMPANY_CREATE_PATH = `${COMPANY_PANEL_PATH}/yeni`;

export const ORG_PANEL_PATHS = {
  club: CLUB_PANEL_PATH,
  company: COMPANY_PANEL_PATH,
  university: UNIVERSITY_PANEL_PATH,
} as const;

/** Paneli olan org türleri (Go `OrgPublicDTO.kind`'in alt kümesi; platform/STK paneli yok). */
export type PanelKind = keyof typeof ORG_PANEL_PATHS;

export function isPanelKind(kind: string): kind is PanelKind {
  return Object.hasOwn(ORG_PANEL_PATHS, kind);
}

/** Etkinlik yönetimi alt sayfaları (`…/etkinlikler/<event_id>/…`). */
function eventPanelPaths(events: string, eventId: string) {
  const home = `${events}/${eventId}`;
  return {
    home,
    form: `${home}/form`,
    registrations: `${home}/kayitlar`,
    registration: (registrationId: string) => `${home}/kayitlar/${registrationId}`,
    staff: `${home}/gorevliler`,
    door: `${home}/kapi`,
    exports: `${home}/disa-aktarma`,
  };
}

/**
 * Ticaret alt sayfaları (WEB-012; satıcı kulüp/üniversite ve alıcı şirket aynı yolları kullanır): teklifler, satılan
 * kalemler (sipariş ayrıntısı satıcı görünümü), satılan kalemlerin iade talepleri (WEB-024, satıcı görünümü),
 * alacaklılar + bakiye + banka hesabı, hakediş ödemeleri, faturalar, hukuki taraflar. Kimlikler Go'nun UUID'leri;
 * tutar ya da IBAN yol/sorgu dizgesine girmez.
 */
function commercePanelPaths(home: string) {
  const offerings = `${home}/teklifler`;
  const sales = `${home}/satislar`;
  const salesRefundRequests = `${sales}/iade-talepleri`;
  const payments = `${home}/odemeler`;
  const payouts = `${payments}/hakedisler`;
  const invoices = `${home}/faturalar`;
  const legalParties = `${home}/yasal`;
  return {
    offerings,
    newOffering: `${offerings}/yeni`,
    offering: (offeringId: string) => `${offerings}/${offeringId}`,
    sales,
    sale: (orderId: string) => `${sales}/${orderId}`,
    salesRefundRequests,
    salesRefundRequest: (refundRequestId: string) => `${salesRefundRequests}/${refundRequestId}`,
    payments,
    payee: (payeeId: string) => `${payments}/alacaklilar/${payeeId}`,
    payouts,
    payout: (payoutId: string) => `${payouts}/${payoutId}`,
    invoices,
    invoice: (invoiceId: string) => `${invoices}/${invoiceId}`,
    legalParties,
    legalParty: (partyId: string) => `${legalParties}/${partyId}`,
  };
}

/**
 * Şirket paneli alt sayfaları (WEB-013; `…/sirket/<org_id>/…`): sepet (WEB-023), siparişler + siparişin iade talebi
 * sayfası ve şirketin iade talepleri (WEB-024), haklar, keşif, erişim izni veren öğrenciler, iletişim talepleri,
 * konuşmalar (WEB-047).
 * Teklif, fatura ve yasal taraf yolları ticaret ağacındandır (`commercePanelPaths`, WEB-012; alıcı şirket aynı yolları
 * kullanır). Kimlikler Go'nun UUID'leri; keşif profili şirketin takma adıyla (`anon_id`, 16
 * karakter base32: kimlik değil). Kişisel veri (ad, arama metni) yol ya da sorguya girmez.
 */
function companyPanelPaths(home: string) {
  const orders = `${home}/siparisler`;
  const refundRequests = `${home}/iade-talepleri`;
  const entitlements = `${home}/haklar`;
  // Keşif menü öğesinin sekmeleri yolun altında (WEB-113, Q-99): Keşif, Erişim verenler, İletişim talepleri.
  const discovery = `${home}/kesif`;
  const students = `${discovery}/erisim-verenler`;
  const contactRequests = `${discovery}/iletisim-talepleri`;
  const conversations = `${home}/konusmalar`;
  const clubInquiries = `${conversations}/kulupler`;
  return {
    // Etkinlik takvimi (WEB-186; tasarım `sirket-takvim-takip` §6.1): kulüp ve üniversite etkinlikleri ay, hafta ve
    // liste görünümünde. İzleme kayıtları (WEB-187) bu yolun altında: pano/liste ve kart ayrıntısı.
    calendar: `${home}/etkinlikler`,
    pipeline: `${home}/etkinlikler/takip`,
    pipelineItem: (itemId: string) => `${home}/etkinlikler/takip/${itemId}`,
    cart: `${home}/sepet`,
    orders,
    order: (orderId: string) => `${orders}/${orderId}`,
    orderPayment: (orderId: string) => `${orders}/${orderId}/odeme`,
    // İade talebi formu ayrı rota değil (WEB-114, koro-design `iadeler.html`): İadeler'de yan panel, sipariş ve kalem
    // ön seçimiyle. Eski `siparisler/<id>/iade` adresi buraya 308 (`MOVED_PATHS`).
    orderRefund: (orderId: string, lineId?: string) =>
      `${refundRequests}?siparis=${orderId}${lineId ? `&kalem=${lineId}` : ''}`,
    refundRequests,
    refundRequest: (refundRequestId: string) => `${refundRequests}/${refundRequestId}`,
    entitlements,
    entitlement: (entitlementId: string) => `${entitlements}/${entitlementId}`,
    usages: `${entitlements}/kullanim`,
    discovery,
    discoveryProfile: (anonId: string) => `${discovery}/${anonId}`,
    students,
    student: (userId: string) => `${students}/${userId}`,
    contactRequests,
    contactRequest: (requestId: string) => `${contactRequests}/${requestId}`,
    // Kabul edilen talepten doğan konuşmalar (WEB-047, BE-162).
    conversations,
    conversation: (conversationId: string) => `${conversations}/${conversationId}`,
    // Mesajlar'ın "Kulüpler" sekmesi (WEB-189): şirketin kulüp ve üniversitelere yazdıkları.
    clubInquiries,
    clubInquiry: (inquiryId: string) => `${clubInquiries}/${inquiryId}`,
  };
}

/** Bir org panelinin yolları (dil öneksiz). Şirket/üniversite panelleri aynı ağacı kendi kökleriyle kullanır. */
export function orgPanelPaths(kind: PanelKind, orgId: string) {
  const home = `${ORG_PANEL_PATHS[kind]}/${orgId}`;
  const events = `${home}/etkinlikler`;
  // İletişim (WEB-011): gönderiler/duyurular, hedefli dağıtımlar, segmentler, denetim kaydı. Kitleler (segment)
  // "Duyurular"ın sekmesidir, yolu onun altında (WEB-113, Q-99).
  const posts = `${home}/duyurular`;
  const segments = `${posts}/kitleler`;
  const receivedInquiries = `${home}/talepler`;
  return {
    home,
    // Sonuçlar: dönem seçimi ve ayrıntılı sayılar; ana sayfada yalnız özeti var (şirket WEB-113, kulüp WEB-197).
    results: `${home}/sonuclar`,
    profile: `${home}/profil`,
    members: `${home}/uyeler`,
    member: (membershipId: string) => `${home}/uyeler/${membershipId}`,
    invitations: `${home}/davetler`,
    events,
    newEvent: `${events}/yeni`,
    event: (eventId: string) => eventPanelPaths(events, eventId),
    // Kulübün resmî sayfalarından toplanan etkinlik önerileri (WEB-092, BE-210): taslağa çevir ya da reddet.
    importedEvents: `${home}/etkinlik-onerileri`,
    posts,
    newPost: `${posts}/yeni`,
    newTargetedPost: `${posts}/hedefli`,
    post: (postId: string) => `${posts}/${postId}`,
    // Gönderim ayrıntısı listenin çekmecesidir (WEB-196); eski `duyurular/gonderimler/<id>` buraya 308.
    dispatch: (dispatchId: string) => `${posts}?${DISPATCH_PARAM}=${dispatchId}`,
    segments,
    // Kitle düzenleyicisi (WEB-113, prototip `kitle.html` "Kitle oluştur"): statik `yeni` UUID'li `[segment]`'ten önce.
    newSegment: `${segments}/yeni`,
    segment: (segmentId: string) => `${segments}/${segmentId}`,
    audit: `${home}/denetim`,
    // Şirketlerden gelen iş birliği talepleri (kulüp ve üniversite; WEB-189).
    receivedInquiries,
    receivedInquiry: (inquiryId: string) => `${receivedInquiries}/${inquiryId}`,
    // Talep alınmayan şirketler (WEB-203): statik `engellenenler` UUID'li `[talep]`'ten önce.
    inquiryBlocks: `${receivedInquiries}/engellenenler`,
    ...commercePanelPaths(home),
    company: companyPanelPaths(home),
  };
}

export type OrgPanelPaths = ReturnType<typeof orgPanelPaths>;
export type EventPanelPaths = ReturnType<OrgPanelPaths['event']>;

/**
 * Üniversite paneline özgü sayfalar (WEB-014; `orgPanelPaths('university', …).home` altında): kulüp tekliflerinin
 * üniversite onayı, üniversitenin kulüpleri, kulüp sahiplik talepleri, denetim kaydı.
 */
export function universityPanelPaths(home: string) {
  return {
    offeringApprovals: `${home}/teklif-onaylari`,
    clubs: `${home}/kulupler`,
    clubClaims: `${home}/sahiplik-talepleri`,
    audit: `${home}/denetim`,
  };
}

/**
 * Platform yönetimi (`(admin)` grubu, WEB-015; finans WEB-017 ve KVKK/DPO WEB-018 kendi yollarını aynı köke ekler).
 * Kimlikler Go'nun UUID'leridir (sayfa biçimi denetler). Kullanıcı arama ölçütleri, e-posta adresi, break-glass
 * gerekçesi ve denetim araması yol ya da sorgu dizgesine **girmez** (bileşen belleğinde); süzgeç olarak yalnız Go'nun
 * enum değerleri ve kişisel olmayan metin (org/üniversite/beceri adı) taşınır.
 */
export const ADMIN_PATH = '/admin';

const adminUsers = `${ADMIN_PATH}/kullanicilar`;
const adminOrgs = `${ADMIN_PATH}/kuruluslar`;
const adminUniversities = `${ADMIN_PATH}/universiteler`;
const adminModeration = `${ADMIN_PATH}/moderasyon`;
const adminCatalog = `${ADMIN_PATH}/katalog`;
// KVKK/DPO (WEB-018): başvuru, metin sürümü ve ihlal kimlikleri Go'nun UUID'leridir; kişi bilgisi yola girmez.
const adminKvkk = `${ADMIN_PATH}/kvkk`;
const adminDataRequests = `${adminKvkk}/basvurular`;
const adminNotices = `${adminKvkk}/metinler`;
const adminBreaches = `${adminKvkk}/ihlaller`;
// Talent denetçisi (WEB-018): öznenin kimliği hiçbir yola ya da sorguya girmez (bileşen belleğinde).
const adminTalent = `${ADMIN_PATH}/talent`;
// Otomatik toplama (WEB-092, BE-210; WEB-101): onay kuyruğu (toplanan etkinlikler), kaynaklar, çekimler, resmî
// listelerden gelen kulüpler. Kaynak ayrıntısı yan paneldir (`?secili=<uuid>`); eski `/<uuid>` yolu oraya 308
// (`MOVED_PATHS`).
const adminIngest = `${ADMIN_PATH}/toplama`;
const adminIngestSources = `${adminIngest}/kaynaklar`;

/**
 * Finans (WEB-017): para hareketleri, hesaplar ve taraflar, kayıtlar. Yol yalnız kimlik (UUID) ve Go enum'u taşır;
 * tutar, IBAN, gönderici adı, havale açıklaması, sipariş referansı araması yola ya da sorguya girmez.
 */
const adminFinance = `${ADMIN_PATH}/finans`;
const financeOrgs = `${adminFinance}/kuruluslar`;

export const ADMIN_FINANCE_PATHS = {
  transfers: `${adminFinance}/gelen-havaleler`,
  transfer: (transferId: string) => `${adminFinance}/gelen-havaleler/${transferId}`,
  payments: `${adminFinance}/odemeler`,
  payment: (paymentId: string) => `${adminFinance}/odemeler/${paymentId}`,
  refunds: `${adminFinance}/iadeler`,
  // Alıcının iade talepleri (WEB-024, BE-132): finansın karar kuyruğu; kabul edilen talep iadeler akışına girer.
  refundRequests: `${adminFinance}/iade-talepleri`,
  refundRequest: (refundRequestId: string) => `${adminFinance}/iade-talepleri/${refundRequestId}`,
  receivables: `${adminFinance}/alacak-tahsilatlari`,
  payouts: `${adminFinance}/hakedisler`,
  payout: (payoutId: string) => `${adminFinance}/hakedisler/${payoutId}`,
  payables: `${adminFinance}/odenebilir-kalemler`,
  bankAccounts: `${adminFinance}/banka-hesaplari`,
  collectionAccounts: `${adminFinance}/tahsilat-hesaplari`,
  orgs: financeOrgs,
  org: (orgId: string) => `${financeOrgs}/${orgId}`,
  payee: (orgId: string, payeeId: string) => `${financeOrgs}/${orgId}/alacaklilar/${payeeId}`,
  legalParties: `${adminFinance}/yasal-taraflar`,
  newLegalParty: `${adminFinance}/yasal-taraflar/yeni`,
  legalParty: (partyId: string) => `${adminFinance}/yasal-taraflar/${partyId}`,
  orders: `${adminFinance}/siparisler`,
  order: (orderId: string) => `${adminFinance}/siparisler/${orderId}`,
  invoices: `${adminFinance}/faturalar`,
  ledger: `${adminFinance}/defter`,
} as const;

export const ADMIN_PATHS = {
  home: ADMIN_PATH,
  users: adminUsers,
  user: (userId: string) => `${adminUsers}/${userId}`,
  platformRoles: `${ADMIN_PATH}/platform-rolleri`,
  eduVerifications: `${ADMIN_PATH}/ogrenci-belgeleri`,
  orgs: adminOrgs,
  org: (orgId: string) => `${adminOrgs}/${orgId}`,
  newClub: `${ADMIN_PATH}/kulupler/yeni`,
  clubClaims: `${ADMIN_PATH}/sahiplik-talepleri`,
  universities: adminUniversities,
  university: (universityId: string) => `${adminUniversities}/${universityId}`,
  reviewQueue: `${adminModeration}/inceleme`,
  reports: `${adminModeration}/sikayetler`,
  report: (reportId: string) => `${adminModeration}/sikayetler/${reportId}`,
  moderationActions: `${adminModeration}/kararlar`,
  skills: `${adminCatalog}/beceriler`,
  services: `${adminCatalog}/hizmetler`,
  offerings: `${adminCatalog}/teklifler`,
  commercePolicies: `${adminCatalog}/ticaret-politikalari`,
  formLintRules: `${adminCatalog}/form-kurallari`,
  dataRequests: adminDataRequests,
  dataRequest: (dsrId: string) => `${adminDataRequests}/${dsrId}`,
  newDataRequest: `${adminDataRequests}/yeni`,
  notices: adminNotices,
  notice: (noticeVersionId: string) => `${adminNotices}/${noticeVersionId}`,
  newNotice: `${adminNotices}/yeni`,
  consentPurposes: `${adminKvkk}/riza-amaclari`,
  retentionPolicies: `${adminKvkk}/saklama-sureleri`,
  destructionLogs: `${adminKvkk}/imha-kayitlari`,
  breaches: adminBreaches,
  newBreach: `${adminBreaches}/yeni`,
  subprocessors: `${adminKvkk}/alt-isleyenler`,
  talentDistribution: `${adminTalent}/dagilim`,
  talentConfig: `${adminTalent}/yapilandirma`,
  talentSubject: `${adminTalent}/kisi-raporu`,
  audit: `${ADMIN_PATH}/denetim`,
  integrations: `${ADMIN_PATH}/entegrasyonlar`,
  emailSuppressions: `${ADMIN_PATH}/eposta-bastirma`,
  ingestSources: adminIngestSources,
  ingestMatches: `${adminIngest}/eslemeler`,
  ingestOptOuts: `${adminIngest}/cikislar`,
  importedEvents: `${adminIngest}/etkinlikler`,
  importedClubs: `${adminIngest}/kulupler`,
  ingestRuns: `${adminIngest}/cekimler`,
  finance: ADMIN_FINANCE_PATHS,
} as const;

/** Gönderim ayrıntısı çekmecesi (WEB-196): duyurular listesinde ve duyuru sayfasında `?gonderim=<id>`. */
export const DISPATCH_PARAM = 'gonderim';

const PANEL_ORG = `/:panel(kulup|sirket)/:org([0-9a-fA-F-]{36})`;
const COMPANY_ORG = `${COMPANY_PANEL_PATH}/:org([0-9a-fA-F-]{36})`;

/** Panelde adı değişen sekme sayfaları (eski yol → yeni yol; alt yollar `:rest*` ile taşınır). */
const PANEL_MOVED_PATHS = [
  {
    source: `${PANEL_ORG}/dagitimlar/:rest*`,
    destination: '/:panel/:org/duyurular/gonderimler/:rest*',
  },
  {
    source: `${PANEL_ORG}/duyurular/gonderimler/:gonderim([0-9a-fA-F-]{36})`,
    destination: `/:panel/:org/duyurular?${DISPATCH_PARAM}=:gonderim`,
  },
  {
    source: `${PANEL_ORG}/segmentler/:rest*`,
    destination: '/:panel/:org/duyurular/kitleler/:rest*',
  },
  {
    source: `${COMPANY_ORG}/ogrenciler/:rest*`,
    destination: `${COMPANY_PANEL_PATH}/:org/kesif/erisim-verenler/:rest*`,
  },
  {
    source: `${COMPANY_ORG}/iletisim-talepleri/:rest*`,
    destination: `${COMPANY_PANEL_PATH}/:org/kesif/iletisim-talepleri/:rest*`,
  },
] as const;

/**
 * Kalıcı taşınan yollar (07 §3: 308, her dil öneki için, sorgu dizesi korunur; `next.config.ts` `redirects()`).
 * Kaynak yol eski sayfanın adresidir (Next yol deseni); hedefte çapa ya da sorgu olabilir. Toplama kaynağının eski
 * ayrıntı sayfası (WEB-092) artık listenin yan panelidir (WEB-101, `?secili=<uuid>`). "Etkinliklerim" listesi ve kayıt/bilet
 * sayfaları Biletler'e (WEB-110).
 */
export const MOVED_PATHS = [
  { source: BOT_INFO_PATH, destination: `${SOURCES_PATH}#${KOROBOT_ANCHOR}` },
  // Panel menüsü (WEB-113, Q-99): "Kampanyalar" → Duyurular, "Adaylar" → Keşif; sekme sayfaları öğenin yolunun altında.
  ...PANEL_MOVED_PATHS,
  // Kişisel alan (WEB-111): Kulüplerim, tek mesaj kutusu, "Gizlenenler", Gizlilik bölümleri.
  { source: '/takip', destination: FOLLOWS_PATH },
  { source: '/takip/sessize-alinanlar', destination: MUTES_PATH },
  { source: '/uyeliklerim', destination: MEMBERSHIPS_PATH },
  { source: '/uyeliklerim/kulup-talepleri', destination: CLUB_CLAIMS_PATH },
  {
    source: '/uyeliklerim/kulup-talepleri/yeni/:kulup',
    destination: `${CLUB_CLAIMS_PATH}/yeni/:kulup`,
  },
  { source: '/mesajlar/konusmalar', destination: MESSAGES_PATH },
  { source: '/mesajlar/konusmalar/:konusma', destination: `${MESSAGES_PATH}/:konusma` },
  { source: '/duyurular/gizlediklerim', destination: HIDDEN_POSTS_PATH },
  { source: SETTINGS_PATH, destination: ACCOUNT_SETTINGS_PATH },
  { source: '/ayarlar/izinler', destination: CONSENTS_PATH },
  { source: '/ayarlar/erisim-izinleri', destination: ACCESS_GRANTS_PATH },
  {
    source: `${adminIngestSources}/:kaynak([0-9a-fA-F-]{36})`,
    destination: `${adminIngestSources}?secili=:kaynak`,
  },
  { source: MY_EVENTS_ROOT, destination: TICKETS_PATH },
  {
    source: `${MY_EVENTS_ROOT}/kayit/:kayit([0-9a-fA-F-]{36})`,
    destination: `${TICKETS_PATH}/:kayit`,
  },
  {
    source: `${MY_EVENTS_ROOT}/kayit/:kayit([0-9a-fA-F-]{36})/bilet`,
    destination: `${TICKETS_PATH}/:kayit`,
  },
  // WEB-114: iade talebi formu İadeler'in yan panelinde (sipariş ön seçimiyle).
  {
    source: `${ORG_PANEL_PATHS.company}/:org([0-9a-fA-F-]{36})/siparisler/:siparis([0-9a-fA-F-]{36})/iade`,
    destination: `${ORG_PANEL_PATHS.company}/:org/iade-talepleri?siparis=:siparis`,
  },
] as const;
