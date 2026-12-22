/**
 * Uzun adlı taklit veri (WEB-206): `text-fit.spec.ts` sayfaları gerçekte karşılaşılabilecek en uzun kurum, etkinlik ve
 * kişi adlarıyla ölçer. Taklit API'nin yanıtı (`mock-api.ts`) alan adına göre değiştirilir: sözleşmeden üretilen
 * rastgele harf dizileri ve sabit verideki kısa adlar uzun Türkçe metne, tutarlar büyük sayılara döner. Kimlik,
 * durum, tür gibi değerlere dokunulmaz. Bütün adlar uydurma.
 */
const LONG = {
  club: [
    'İstanbul Teknik Üniversitesi Sürdürülebilirlik ve Girişimcilik Kulübü',
    'Uluslararası İlişkiler ve Karşılaştırmalı Siyaset Araştırmaları Topluluğu',
    'Endüstri Ürünleri Tasarımı ve İnsan Bilgisayar Etkileşimi Topluluğu',
    'Elektrik Elektronik Mühendisliği Öğrencileri Dayanışma Kulübü',
  ],
  company: [
    'Örnek Anadolu Bilişim Teknolojileri ve Danışmanlık Hizmetleri A.Ş.',
    'Kuzeydoğu Yenilenebilir Enerji Sistemleri Sanayi ve Ticaret Ltd. Şti.',
    'Mavi Vadi Telekomünikasyon Altyapı Mühendisliği Sanayi ve Ticaret A.Ş.',
  ],
  university: [
    'Afyonkarahisar Uygulamalı Bilimler ve Teknoloji Üniversitesi',
    'Örnek Uluslararası Sağlık Bilimleri ve Teknoloji Üniversitesi',
  ],
  title: [
    'Üniversitelerarası Sürdürülebilirlik ve Girişimcilik Zirvesi: Yenilenebilir Enerji Teknolojilerinde Kariyer Fırsatları',
    'Yapay Zekâ Destekli Ürün Geliştirme Atölyesi ve Mezunlarla Kariyer Söyleşisi, 2026-2027 Güz Dönemi Açılış Buluşması',
    'Disiplinlerarası Tasarım Odaklı Düşünme Kampı: Fikirden Prototipe Üç Günlük Uygulamalı Çalışma ve Değerlendirme',
    'Telekomünikasyon Mühendisliğinde Profesyonelleşme: Sektör Temsilcileriyle Mülakat Simülasyonu ve Özgeçmiş Atölyesi',
  ],
  firstName: ['Muhammed Abdurrahman', 'Ayşenur Gülbahar', 'Abdülkerim Selahattin'],
  lastName: ['Karaosmanoğulları', 'Büyükkaramustafaoğlu', 'Hacıabdurrahmanoğlu'],
  person: [
    'Muhammed Abdurrahman Büyükkaramustafaoğlu',
    'Ayşenur Gülbahar Karaosmanoğulları',
    'Abdülkerim Selahattin Hacıabdurrahmanoğlu',
  ],
  email: [
    'muhammedabdurrahman.buyukkaramustafaoglu@ogrenci.ornekuniversitesi.edu.tr',
    'surdurulebilirlik-ve-girisimcilik-kulubu@topluluk.ornekuniversitesi.edu.tr',
  ],
  city: ['Afyonkarahisar', 'Kahramanmaraş', 'Çanakkale'],
  district: ['Mustafakemalpaşa', 'Gaziosmanpaşa'],
  department: [
    'Metalurji ve Malzeme Mühendisliği (İngilizce, İkinci Öğretim)',
    'Moleküler Biyoteknoloji ve Biyoenformatik Mühendisliği',
  ],
  place: [
    'Merkez Kampüs Kongre ve Kültür Merkezi, Büyük Konferans Salonu (B Blok, Kat 3)',
    'Mühendislik Fakültesi Disiplinlerarası Araştırma Laboratuvarları Binası, Z-14',
  ],
  address: [
    'Yenimahalle Mahallesi, Üniversiteler Caddesi, Teknoloji Geliştirme Bölgesi, Girişimcilik Merkezi No: 128/14 Kat: 7',
  ],
  text: [
    'Kulübün gönderdiği yetkilendirme belgesindeki bilgiler üniversitenin öğrenci toplulukları listesindekilerle karşılaştırıldı; danışman onayı eksik olduğu için başvurunun güncel belgeyle yeniden gönderilmesi gerekiyor. Sorular için kulüp yönetimiyle iletişime geçilebilir.',
    'Etkinlik boyunca giriş alanında stant kurulacak, sponsor logosu bütün basılı ve dijital materyallerde kullanılacak; değerlendirilemeyen başvurular için bilgilendirme e-postası ayrıca gönderilecektir.',
  ],
  label: [
    'Etkinliğe katılım gerekçeni ve sürdürülebilirlik alanındaki deneyimini kısaca anlat',
    'Sponsorluk kapsamında afişte ve dijital materyallerde kullanılacak logo',
  ],
  group: ['Telekomünikasyon ve bilişim altyapısı', 'Sürdürülebilirlik danışmanlığı'],
  website: [
    'https://www.surdurulebilirlik-ve-girisimcilik-kulubu.ornekuniversitesi.example/etkinlikler/2026-2027/guz-donemi',
  ],
  domain: ['ogrenci.kahramanmarasteknolojiuniversitesi.edu.tr'],
  handle: ['ornek.surdurulebilirlik_kulubu'],
  file: ['etkinlik-sponsorluk-sozlesmesi-imzali-nusha-2026-2027-guz-donemi-son-hali.pdf'],
  taxOffice: ['Büyük Mükellefler Vergi Dairesi Başkanlığı'],
  bank: ['Örnek Türkiye Kalkınma ve Yatırım Bankası Anonim Şirketi'],
  orderNo: ['KO-2026-004218', 'KO-2026-000317'],
  invoiceNo: ['KOR2026000000123'],
  reference: ['HVL20261204123456'],
  taxNo: ['1234567890'],
  iban: ['TR** **** **** **** **** **12 34'],
  phone: ['+90 5** *** ** 12'],
  postalCode: ['34000'],
  country: ['TR'],
  version: ['2026-1'],
  date: ['2026-12-30'],
  account: ['platform_commission_revenue', 'seller_payable'],
  action: [
    'messaging.contact_request.list_received',
    'identity.edu_verification.submit_document',
    // Sözlükte adı olmayan kod ham hâliyle görünür (WEB-212).
    'future_module.unknown_long_entity.not_yet_named',
  ],
  resourceType: [
    // Sözlükte adı olmayan tür ham hâliyle görünür (WEB-215).
    'future_unknown_long_resource_type',
    // Üç kurumun kaydında da en az biri çıkar (`audit-names.spec.ts`); sıra seçimi belirler.
    'receivable_collection',
    'event_export',
  ],
  skill: [
    'İstatistiksel Süreç Kontrolü ve Altı Sigma Yöntemleriyle Kalite İyileştirme (DMAIC, Minitab ve Kontrol Grafikleri Uygulamaları)',
    'Coğrafi Bilgi Sistemleriyle Mekânsal Veri Analizi, Uzaktan Algılama ve Tematik Harita Üretimi (ArcGIS Pro, QGIS, Google Earth Engine)',
  ],
  service: ['social_media_post', 'targeted_post_quota'],
  code: ['document_verification_required'],
  userAgent: [
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
  ],
  ip: ['2001:0db8:85a3:0000:0000:8a2e:0370:7334'],
  // Kişiye yalnız ağ öneki gider (sözleşme: /24 ya da /48).
  ipPrefix: ['2001:4db8:85a3::/48'],
} satisfies Record<string, readonly string[]>;
type Kind = keyof typeof LONG;

/** Sabit verideki gerçek değeri korunan türler: yalnız üretilmiş rastgele harf dizisi değişir. */
const ONLY_RANDOM: ReadonlySet<Kind> = new Set<Kind>([
  'label',
  'code',
  'date',
  'version',
  'country',
  'postalCode',
  'taxNo',
  'iban',
  'phone',
  'website',
  'reference',
  'account',
  'action',
  'resourceType',
  'service',
  'orderNo',
  'invoiceNo',
  'group',
]);

/** Metin olmayan alanlar (kimlik, durum, dosya adresi). `action`, `resource_type` ve `account_code` aşağıda ayrıca. */
const NOT_TEXT =
  /(^|_)(id|ids|slug|cursor|url_token|token|etag|sha256|key|payload|secret_base32|otpauth_uri|link_path|path|status|kind|currency|timezone|locale|format|metric|module|template|anchor|column|pattern)$|^(logo|cover|avatar|image|upload|receipt|download|authorize).*url$/;

/** Alan adı → tür; ilk eşleşen kazanır. */
const BY_KEY: readonly (readonly [RegExp, Kind])[] = [
  [/^(website_url|url|external_url|registration_url|source_url|online_url)$/, 'website'],
  [/email_domain|^domain$|source_host/, 'domain'],
  [/email/, 'email'],
  [/^first_name$/, 'firstName'],
  [/^last_name$/, 'lastName'],
  [/handle|username|external_account/, 'handle'],
  [/file_name|filename/, 'file'],
  [/tax_office/, 'taxOffice'],
  [/bank_name/, 'bank'],
  [/order_no/, 'orderNo'],
  [/invoice_no/, 'invoiceNo'],
  [/bank_reference|_ref$|reference_code|confirmation_code|manual_code|mersis/, 'reference'],
  [/^tax_no/, 'taxNo'],
  [/iban/, 'iban'],
  [/phone|number_hint/, 'phone'],
  [/postal/, 'postalCode'],
  [/country/, 'country'],
  [/version/, 'version'],
  [/(_date|_month|deadline|graduation|^month|period)$/, 'date'],
  [/user_agent/, 'userAgent'],
  [/^ip$/, 'ip'],
  [/^ip_prefix$/, 'ipPrefix'],
  [/city|region/, 'city'],
  [/district/, 'district'],
  [/^(line1|line2|address)$/, 'address'],
  [/location/, 'place'],
  [/_code$|^code$|adapter|service|signal|size_band/, 'code'],
  [/category|sector|cohort|role|^source$/, 'group'],
  [/club_name|organizer_name|seller_name|seller_title/, 'club'],
  [/buyer_name|buyer_title|party_title|holder|organization_name|sender_name/, 'company'],
  [/university_name/, 'university'],
  [/org_name/, 'club'],
  [
    /(display|display_name|requester_name|assignee|full_name|staff_display)$|_display$|created_by|reviewed_by|assigned_to/,
    'person',
  ],
  [/department|faculty/, 'department'],
  [/label|field_key/, 'label'],
  [/title|subject|headline|next_step|memo/, 'title'],
  [
    /reason|note|description|summary|details|explanation|about|bio|body|text|message|evidence|error|instructions|legal_basis|_value$/,
    'text',
  ],
];

/** `name` alanının türü içinde durduğu nesneden anlaşılır (`university.name`, `skill.name`). */
const NAME_BY_PARENT: readonly (readonly [RegExp, Kind])[] = [
  [/univers/, 'university'],
  [/department|faculty|program/, 'department'],
  [/company|buyer|sponsor/, 'company'],
  [/skill/, 'skill'],
  [/category|sector|interest/, 'group'],
];

type Json = Record<string, unknown>;

function kindOf(key: string, parent: string, siblings: Json): Kind | undefined {
  if (key === 'account_code') return 'account';
  if (key === 'action') return 'action';
  if (key === 'resource_type') return 'resourceType';
  const has = (...names: string[]) => names.some((name) => name in siblings);
  if (key === 'service_code' || (key === 'code' && has('fulfillment_type'))) return 'service';
  if (
    key === 'category' &&
    (has('price', 'unit_price', 'service_type_id', 'service_code', 'service', 'fulfillment_type') ||
      ('code' in siblings && 'name' in siblings))
  ) {
    return 'service';
  }
  if (NOT_TEXT.test(key)) return undefined;
  if (/^(name|short_name|name_tr|name_en)$/.test(key)) {
    const orgKind = siblings.kind ?? siblings.org_kind;
    if (orgKind === 'university' || 'yok_code' in siblings) return 'university';
    if (orgKind === 'company') return 'company';
    if ('skill_id' in siblings) return 'skill';
    return NAME_BY_PARENT.find(([pattern]) => pattern.test(parent))?.[1] ?? 'club';
  }
  return BY_KEY.find(([pattern]) => pattern.test(key))?.[1];
}

/** Üretilmiş rastgele dizi (`faker.string.alpha`): karışık harfli, boşluksuz. */
const isRandom = (value: string) =>
  /^[A-Za-z]{10,}$/.test(value) && /[a-z][A-Z]|[A-Z]{2}/.test(value);
/** Sözleşmenin sabit seçeneği ya da kodu (`pending_review`, `TRY`). */
const isOption = (value: string) => /^[a-z0-9_.:-]+$|^[A-Z0-9_]+$/.test(value);

function pick(kind: Kind, value: string): string {
  let hash = 0;
  for (const ch of value) hash = (Math.imul(hash, 31) + ch.charCodeAt(0)) | 0;
  const names = LONG[kind];
  return names[Math.abs(hash) % names.length]!;
}

/** Yanıtın uzun adlı hâli; biçim (alanlar, dizi boyları, kimlikler) aynı kalır. */
export function withLongNames(value: unknown, key = '', parent = '', siblings: Json = {}): unknown {
  if (Array.isArray(value)) return value.map((v) => withLongNames(v, key, parent, siblings));
  if (value && typeof value === 'object') {
    const own = value as Json;
    return Object.fromEntries(
      Object.entries(own).map(([k, v]) => [
        k,
        withLongNames(v, k, v && typeof v === 'object' ? parent : key, own),
      ]),
    );
  }
  if (typeof value === 'number') {
    const money = /amount|minor|kurus|price|gross|net|total_|balance/.test(key);
    return money && !/count/.test(key) && Number.isInteger(value) && value > 0
      ? value * 137
      : value;
  }
  // Tarih alanı metin türüne benzeyen ad taşıyabilir (`email_verified_at`).
  if (typeof value !== 'string' || !value || /^\d{4}-\d{2}-\d{2}(T|$)/.test(value)) return value;
  const random = isRandom(value);
  if (!random && isOption(value)) return value;
  const kind = kindOf(key.toLowerCase(), parent, siblings);
  if (!kind) return value;
  // Sabit verideki uzun gövde (hukuk metni) ve biçimli değerler (tarih, belge no) olduğu gibi kalır.
  if (!random && (ONLY_RANDOM.has(kind) || (kind === 'text' && value.length > 200))) return value;
  return pick(kind, value);
}
