import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import type { Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import {
  ANON_PROFILE_ID,
  CART_LINES,
  CART_USER_ID,
  CLUB_ID,
  CLUB_SLUG,
  COMPANY_ID,
  CONSENT_RENEWAL_NOTICES,
  CONSENT_RENEWAL_SESSION_VALUE,
  CONVERSATION_ID,
  DISCOVERY_DEPARTMENT,
  EVENT_ID,
  EVENT_SLUG,
  IMPORTED_EVENT_ID,
  INSTAGRAM_BROKEN_SESSION_VALUE,
  INSTAGRAM_CONNECTED_SESSION_VALUE,
  INSTAGRAM_DELETION_CODE,
  LOGIN_REFUSED,
  PENDING_REQUEST_ID,
  PENDING_REQUEST_SUBJECT,
  RECORD_ID,
  REGISTRATION_ID,
  REGISTRATION_NOTICES,
  SHOTS_SESSION_VALUE,
  SIGNUP_DETAILS_SESSION_VALUE,
  SUSPENDED_COMPANY_SESSION_VALUE,
  TICKET_MANUAL_CODE,
  UNCLAIMED_CLUB_SLUG,
  UNIVERSITY_ID,
} from '../e2e/fixtures';
import { fillPattern, routeParam } from '../e2e/routes';

/**
 * Tasarım karşılaştırma görüntüleri (WEB-118): koro-design `teslim/{site,panel}/ekranlar.json`'daki her ekranın
 * koro-web'deki karşılığı. Rota ve oturum burada elle eşlenir (ürün rotası prototip adından farklı: NOTLAR §2 +
 * WEB-109…114 rota kararları); ad, öncelik ve hedef görüntüler JSON'dan. Tasarım klasörü olmayan makinede (CI,
 * WEB-140) aynı ekranlar bu eşlemeden, hedefsiz çekilir. Bu ekranların yalnız varsayılan hâli çekilir (`durum`/`adim`
 * sorgusu yok); açılır kutu, ikinci adım gibi hâller `EK`'te. Kayıt kimlikleri e2e fikstürlerinden.
 */
export type Yuzey = 'site' | 'panel';
export type Kullanici = 'anonim' | 'ogrenci' | 'yonetici';
export type Tema = 'beyaz' | 'gece';

/** Rota ya da "rota yok" gerekçesi (manifest'e yazılır, ekran atlanır). `oturum`: sitede öğrenci oturumuyla açılır. */
type Eslem = { rota: string; oturum?: true; not?: string } | { rotaYok: string };

/** Şirket panelinin kökü (oturumdaki kişi `company_owner`: prototipin "Yönetici" rolü). */
const SIRKET = `/sirket/${COMPANY_ID}`;

const SITE: Readonly<Record<string, Eslem>> = {
  'ana-sayfa': { rota: '/' },
  etkinlikler: { rota: '/etkinlikler' },
  etkinlik: { rota: `/etkinlikler/${EVENT_ID}-${EVENT_SLUG}` },
  'kayit-tamam': {
    rotaYok: 'Kayıt penceresinin gönderim sonrası hâli (etkinlik ayrıntısı içinde); ayrı rota yok',
  },
  toplanan: { rota: `/etkinlikler/toplanan/${IMPORTED_EVENT_ID}` },
  kulup: { rota: `/kulupler/${CLUB_SLUG}` },
  universite: { rota: `/universiteler/${UNIVERSITY_ID}` },
  giris: { rota: '/giris' },
  kayit: { rota: '/kayit' },
  biletler: { rota: '/biletler', oturum: true },
  bilet: { rota: `/biletler/${REGISTRATION_ID}`, oturum: true },
  kulupler: { rota: '/kulupler' },
  universiteler: { rota: '/universiteler' },
  // Varsayılan hâl "hazır": belirteç adresin parçasında (`#token=`), sayfa onay düğmesini gösterir.
  dogrula: { rota: `/dogrula#token=e2e${'A'.repeat(40)}` },
  'ogrenci-dogrulama': { rota: '/profil/ogrenci-dogrulama', oturum: true },
  bildirimler: { rota: '/bildirimler', oturum: true },
  mesajlar: { rota: '/mesajlar', oturum: true },
  // Varsayılan hâl "talep": bekleyen iletişim talebi (fikstürde sabit talep kabul edilmiş, öteki kimlik bekleyen).
  konusma: { rota: `/mesajlar/talepler/${RECORD_ID}`, oturum: true },
  profil: { rota: '/profil', oturum: true },
  kuluplerim: { rota: '/kuluplerim', oturum: true },
  gizlilik: { rota: '/ayarlar/gizlilik', oturum: true },
  hata: { rota: '/bulunmayan-sayfa', not: '404 hâli (durum=bulunamadi)' },
  duyurular: { rota: '/duyurular', oturum: true },
  gonderi: { rota: `/gonderiler/${RECORD_ID}`, not: 'gönderi sözleşmeden üretilmiş taklit yanıt' },
  'sifre-sifirla': { rota: '/sifre-sifirla' },
  ayarlar: { rota: '/ayarlar/hesap', oturum: true, not: 'varsayılan adım: hesap' },
  kaynaklar: { rota: '/kaynaklar' },
  hukuki: { rota: '/aydinlatma-metni', not: 'varsayılan adım: aydınlatma' },
  sirketler: { rota: '/sirketler' },
  davet: { rota: `/davet#token=e2e${'A'.repeat(40)}` },
  'abonelikten-cik': { rota: `/abonelikten-cik/e2e${'A'.repeat(40)}` },
  icin: { rota: '/kulupler-icin', not: 'varsayılan adım: kulüp' },
  'kulup-sky-lab': { rota: `/kulupler/${UNCLAIMED_CLUB_SLUG}`, not: 'sahiplenilmemiş kulüp' },
};

const PANEL: Readonly<Record<string, Eslem>> = {
  'genel-bakis': { rota: SIRKET },
  sonuclar: { rota: `${SIRKET}/sonuclar` },
  gonderiler: { rota: `${SIRKET}/duyurular` },
  // Org panelinde kayıt kimliği yerine org'un kendi kimliği: taklit sahipliği ona çevirir (`adoptOrg`).
  gonderim: { rota: `${SIRKET}/duyurular/gonderimler/${COMPANY_ID}` },
  kitle: { rota: `${SIRKET}/duyurular/kitleler/${COMPANY_ID}` },
  siparis: { rota: `${SIRKET}/siparisler/${COMPANY_ID}` },
  'faz2-kesif': { rotaYok: 'Faz 2 yer tutucusu (kodlanmaz)' },
  paketler: { rota: `${SIRKET}/teklifler` },
  paket: { rota: `${SIRKET}/teklifler/${COMPANY_ID}` },
  sepet: { rota: `${SIRKET}/sepet` },
  siparisler: { rota: `${SIRKET}/siparisler` },
  haklar: { rota: `${SIRKET}/haklar` },
  // Varsayılan hâl "dolu" = hedefli kitle seçili (`yeni` herkese açık hâl).
  'duyuru-yaz': { rota: `${SIRKET}/duyurular/hedefli` },
  kesif: { rota: `${SIRKET}/kesif` },
  aday: { rota: `${SIRKET}/kesif/${ANON_PROFILE_ID}` },
  'iletisim-talepleri': { rota: `${SIRKET}/kesif/iletisim-talepleri` },
  mesajlar: { rota: `${SIRKET}/konusmalar` },
  iadeler: { rota: `${SIRKET}/iade-talepleri` },
  'erisim-verenler': { rota: `${SIRKET}/kesif/erisim-verenler` },
  finans: { rota: `${SIRKET}/faturalar` },
  ayarlar: { rota: `${SIRKET}/profil`, not: 'varsayılan adım: profil' },
  basvuru: { rota: '/sirket/yeni' },
};

/**
 * Tasarımı olmayan kurum panelleri (WEB-124): kulüp, üniversite ve yönetim panellerinden temsilci ekranlar (sınıfsız
 * başlık ve taban öğe stilinin en çok göründüğü sayfalar; toplama: WEB-133, WEB-135, WEB-147). Hedef görüntü yok; önce/sonra
 * karşılaştırması için. Yol kalıbı e2e rota envanterinin parametreleriyle dolar; anahtar `kurum-<kalıp>`
 * (`npm run shots -- -g kurum-`).
 */
const KURUM: readonly string[] = [
  '/kulup/[org]',
  '/kulup/[org]/uyeler',
  '/kulup/[org]/profil',
  '/kulup/[org]/odemeler',
  '/kulup/[org]/satislar/[siparis]',
  '/kulup/[org]/etkinlikler/[etkinlik]/form',
  '/universite/[org]',
  '/universite/[org]/teklif-onaylari',
  '/universite/[org]/odemeler/alacaklilar/[alacakli]',
  '/admin/kullanicilar/[kullanici]',
  '/admin/kuruluslar/[kurulus]',
  '/admin/katalog/teklifler',
  '/admin/moderasyon/inceleme',
  '/admin/finans/faturalar',
  '/admin/finans/iadeler',
  '/admin/finans/kuruluslar/[kurulus]/alacaklilar/[alacakli]',
  '/admin/toplama/kaynaklar',
  '/admin/toplama/eslemeler',
  '/admin/toplama/cikislar',
];

type EkEkran = Pick<
  Ekran,
  'yuzey' | 'anahtar' | 'ad' | 'kullanici' | 'hazirla' | 'oturumDegeri'
> & {
  rota: string;
};

const ETIKET = {
  sifirla: tr.auth.reset,
  alan: tr.auth.fields,
  sektorAra: tr.ui.comboboxSearch,
} as const;

/** Parola sıfırlamada SMS yolu: istek formu → kod ekranı (Go'nun 1. adımı, WEB-127). */
async function smsKodEkrani(page: Page) {
  const { sifirla } = ETIKET;
  await page
    .getByRole('textbox', { name: sifirla.email, exact: true })
    .fill('e2e-ogrenci@example.test');
  // SMS seçilince gönderme düğmesinin adı kanala göre değişir (WEB-164).
  await page.getByRole('radio', { name: sifirla.channelSms, exact: true }).check();
  await page.getByRole('button', { name: sifirla.smsSubmit, exact: true }).click();
  await page.getByRole('heading', { name: sifirla.smsTitle }).waitFor();
}

/** Aramalı seçici açık (`Combobox`, WEB-129). */
async function seciciyiAc(page: Page, etiket: string) {
  await page.getByRole('combobox', { name: etiket, exact: true }).click();
  await page.getByPlaceholder(ETIKET.sektorAra).waitFor();
}

/** Kaydın 2. adımı (Hesap): kişi türü seçili gelir (öğrenci). Metinler uydurma, tarayıcı isteğinde verilir. */
async function kayitHesapAdimi(page: Page) {
  const { register } = tr.auth;
  await page.route('**/api/v1/notices/current**', (route) =>
    route.fulfill({ json: { items: REGISTRATION_NOTICES } }),
  );
  await page.reload({ waitUntil: 'load' });
  await page.getByRole('button', { name: register.continue, exact: true }).click();
  await page.getByRole('heading', { name: register.title }).waitFor();
}

/** Boş gönderilen form: alan hataları ve hata özeti (`ApiForm`); istek gitmez. */
async function hataliGonder(page: Page, dugme: string) {
  await page.getByRole('button', { name: dugme, exact: true }).click();
  await page.getByRole('alert', { name: tr.forms.summaryTitle, exact: true }).waitFor();
}

const INSTAGRAM_DONUS = '/instagram-baglantisi';

/** Instagram onayından dönüş (WEB-152): bekleyen kulüp kaydı yazılır, dönüş adresi yeniden açılır. */
async function instagramDonusu(page: Page, sorgu: string, baslik: string) {
  await page.evaluate(
    ([anahtar, kulup]) => window.sessionStorage.setItem(anahtar!, kulup!),
    ['koro.instagram.club', CLUB_ID],
  );
  await page.goto(`${INSTAGRAM_DONUS}?${sorgu}`, { waitUntil: 'load' });
  await page.getByRole('heading', { name: baslik, exact: true }).waitFor();
}

/** Sepetin sekme kaydı (`features/purchases/cart/store.ts` şeması) yazılıp sayfa yenilenir. */
async function sepetiDoldur(page: Page) {
  await page.evaluate(
    ([anahtar, kayit]) => window.sessionStorage.setItem(anahtar!, kayit!),
    [`koro.cart.v1.${COMPANY_ID}`, JSON.stringify({ user_id: CART_USER_ID, lines: CART_LINES })],
  );
  await page.reload({ waitUntil: 'load' });
  await page.getByText(CART_LINES[1]!.title).first().waitFor();
  await page
    .getByText(tr.purchases.cart.quote.pending, { exact: true })
    .waitFor({ state: 'detached' });
}

/**
 * Varsayılan hâli yetmeyen ekranlar (WEB-140; WEB-124…138'in değiştirdikleri): `hazirla` sayfa yüklendikten sonra
 * istenen hâle getirir, `oturumDegeri` taklidin başka bir hesap/kurum durumu döndürdüğü oturumdur. Hedef görüntü yok.
 */
const EK: readonly EkEkran[] = [
  {
    yuzey: 'site',
    anahtar: 'giris-hatali',
    ad: 'Giriş: reddedildi (doğrulama ipucu, yeniden gönder)',
    kullanici: 'anonim',
    rota: '/giris',
    hazirla: async (page) => {
      const { login, fields } = tr.auth;
      await page.route('**/api/v1/auth/sessions', (route) => route.fulfill(LOGIN_REFUSED));
      await page
        .getByRole('textbox', { name: fields.email, exact: true })
        .fill('e2e-ogrenci@example.test');
      await page.getByLabel(fields.password, { exact: true }).fill('e2e-uydurma-deger');
      await page.getByRole('button', { name: login.submit, exact: true }).click();
      await page.getByText(login.unverifiedHint, { exact: true }).waitFor();
    },
  },
  {
    yuzey: 'site',
    anahtar: 'sifre-sifirla-baglanti',
    ad: 'E-postadaki bağlantı: parolanı belirle',
    kullanici: 'anonim',
    rota: `/sifre-sifirla#token=e2e${'A'.repeat(40)}`,
    hazirla: (page) =>
      page.getByRole('heading', { name: tr.auth.reset.linkTitle, exact: true }).waitFor(),
  },
  {
    yuzey: 'site',
    anahtar: 'kayit-bilgileri-onayi',
    ad: 'Kayıt bilgilerinin onayı (oturumlu kapı)',
    kullanici: 'ogrenci',
    rota: '/panel',
    oturumDegeri: SIGNUP_DETAILS_SESSION_VALUE,
    hazirla: (page) =>
      page.getByRole('heading', { name: tr.signupDetails.prompt.title, exact: true }).waitFor(),
  },
  {
    yuzey: 'site',
    anahtar: 'sifre-sifirla-sms-kod',
    ad: 'Parola sıfırlama, SMS: kod',
    kullanici: 'anonim',
    rota: '/sifre-sifirla',
    hazirla: smsKodEkrani,
  },
  {
    yuzey: 'site',
    anahtar: 'sifre-sifirla-sms-parola',
    ad: 'Parola sıfırlama, SMS: yeni parola',
    kullanici: 'anonim',
    rota: '/sifre-sifirla',
    hazirla: async (page) => {
      const { sifirla, alan } = ETIKET;
      await smsKodEkrani(page);
      await page.getByRole('textbox', { name: alan.smsCode, exact: true }).fill('123456');
      await page.getByRole('button', { name: sifirla.smsVerifySubmit, exact: true }).click();
      await page.getByRole('heading', { name: sifirla.newTitle }).waitFor();
    },
  },
  {
    yuzey: 'site',
    anahtar: 'davet-ozet',
    ad: 'Davet: oturumlu, kurum ve rol özeti',
    kullanici: 'ogrenci',
    rota: `/davet#token=e2e${'A'.repeat(40)}`,
    hazirla: (page) => page.getByText(tr.invitations.introFor.company, { exact: true }).waitFor(),
  },
  {
    yuzey: 'site',
    anahtar: 'sirketler-sektor',
    ad: 'Şirketler: sektör seçici açık',
    kullanici: 'anonim',
    rota: '/sirketler',
    hazirla: (page) => seciciyiAc(page, tr.public.filters.sector),
  },
  {
    yuzey: 'site',
    anahtar: 'kulup-duyurular',
    ad: 'Kulübün bütün duyuruları',
    kullanici: 'anonim',
    rota: `/kulupler/${CLUB_SLUG}/duyurular`,
  },
  {
    yuzey: 'site',
    anahtar: 'bilet-onayli',
    ad: 'Bilet: onaylı (QR, elle kod, eylemler)',
    kullanici: 'ogrenci',
    rota: `/biletler/${REGISTRATION_ID}`,
    oturumDegeri: SHOTS_SESSION_VALUE,
    hazirla: (page) => page.getByText(TICKET_MANUAL_CODE, { exact: true }).first().waitFor(),
  },
  {
    yuzey: 'site',
    anahtar: 'ogrenci-dogrulama-yontem',
    ad: 'Öğrenci doğrulama: yöntem formu',
    kullanici: 'ogrenci',
    rota: '/profil/ogrenci-dogrulama',
    oturumDegeri: SHOTS_SESSION_VALUE,
    hazirla: (page) => page.getByText(tr.profile.edu.method, { exact: true }).waitFor(),
  },
  {
    yuzey: 'site',
    anahtar: 'gizlilik-izin-yenileme',
    ad: 'Gizlilik: yenilenmesi gereken izin',
    kullanici: 'ogrenci',
    rota: '/ayarlar/gizlilik',
    oturumDegeri: CONSENT_RENEWAL_SESSION_VALUE,
    hazirla: async (page) => {
      await page.route('**/api/v1/notices/current**', (route) =>
        route.fulfill({ json: { items: CONSENT_RENEWAL_NOTICES } }),
      );
      await page.reload({ waitUntil: 'load' });
      await page.getByText(tr.privacy.consents.renewalRequired, { exact: true }).waitFor();
    },
  },
  {
    yuzey: 'site',
    anahtar: 'mesajlar-bekleyen',
    ad: 'Mesajlar: bekleyen talep (sayaçlı sekme)',
    kullanici: 'ogrenci',
    rota: '/mesajlar',
    oturumDegeri: SHOTS_SESSION_VALUE,
    hazirla: (page) => page.getByText(PENDING_REQUEST_SUBJECT).first().waitFor(),
  },
  {
    yuzey: 'site',
    anahtar: 'konusma-bekleyen',
    ad: 'Konuşma: bekleyen talep (listede seçili satır)',
    kullanici: 'ogrenci',
    rota: `/mesajlar/talepler/${PENDING_REQUEST_ID}`,
    oturumDegeri: SHOTS_SESSION_VALUE,
  },
  {
    yuzey: 'site',
    anahtar: 'konusma-acik',
    ad: 'Konuşma: açık (panelle ortak bileşenin site görünümü)',
    kullanici: 'ogrenci',
    rota: `/mesajlar/${CONVERSATION_ID}`,
  },
  {
    yuzey: 'site',
    anahtar: 'kayit-hesap',
    ad: 'Kayıt: Hesap adımı',
    kullanici: 'anonim',
    rota: '/kayit',
    hazirla: kayitHesapAdimi,
  },
  {
    yuzey: 'site',
    anahtar: 'kayit-bilgiler',
    ad: 'Kayıt: Bilgiler adımı',
    kullanici: 'anonim',
    rota: '/kayit',
    hazirla: async (page) => {
      const { register, fields } = tr.auth;
      await kayitHesapAdimi(page);
      await page
        .getByRole('textbox', { name: fields.email, exact: true })
        .fill('e2e-ogrenci@example.test');
      await page.getByLabel(fields.password, { exact: true }).fill('e2e-uydurma-deger');
      await page.getByRole('button', { name: register.continue, exact: true }).click();
      await page.getByRole('heading', { name: register.detailsTitle }).waitFor();
      await page.getByRole('checkbox').waitFor();
    },
  },
  {
    yuzey: 'site',
    anahtar: 'instagram-veri-silme',
    ad: 'Instagram verilerinin silinmesi: onay kodu',
    kullanici: 'anonim',
    rota: `/instagram-veri-silme#code=${INSTAGRAM_DELETION_CODE}`,
    hazirla: (page) => page.getByText(INSTAGRAM_DELETION_CODE, { exact: true }).waitFor(),
  },
  {
    yuzey: 'site',
    anahtar: 'instagram-donus-baglandi',
    ad: 'Instagram dönüşü: bağlandı',
    kullanici: 'yonetici',
    rota: INSTAGRAM_DONUS,
    hazirla: (page) =>
      instagramDonusu(page, 'code=e2e&state=e2e', tr.instagram.return.connectedTitle),
  },
  {
    yuzey: 'site',
    anahtar: 'instagram-donus-vazgecti',
    ad: 'Instagram dönüşü: onay verilmedi',
    kullanici: 'yonetici',
    rota: INSTAGRAM_DONUS,
    hazirla: (page) =>
      instagramDonusu(page, 'error=access_denied', tr.instagram.return.deniedTitle),
  },
  {
    yuzey: 'site',
    anahtar: 'instagram-donus-hata',
    ad: 'Instagram dönüşü: başka kulübe bağlı',
    kullanici: 'yonetici',
    rota: INSTAGRAM_DONUS,
    hazirla: async (page) => {
      const code = 'ingest.instagram_connected_elsewhere';
      await page.route(`**/api/v1/orgs/${CLUB_ID}/instagram-connection`, (route) =>
        route.fulfill({
          status: 409,
          contentType: 'application/problem+json',
          body: JSON.stringify({ type: `urn:koro:problem:${code}`, code, status: 409 }),
        }),
      );
      await instagramDonusu(page, 'code=e2e&state=e2e', tr.instagram.return.failedTitle);
    },
  },
  {
    yuzey: 'panel',
    anahtar: 'kulup-oneriler-instagram-yok',
    ad: 'Etkinlik önerileri: Instagram bağlı değil',
    kullanici: 'yonetici',
    rota: `/kulup/${CLUB_ID}/etkinlik-onerileri`,
  },
  {
    yuzey: 'panel',
    anahtar: 'kulup-oneriler-instagram-bagli',
    ad: 'Etkinlik önerileri: Instagram bağlı',
    kullanici: 'yonetici',
    rota: `/kulup/${CLUB_ID}/etkinlik-onerileri`,
    oturumDegeri: INSTAGRAM_CONNECTED_SESSION_VALUE,
    hazirla: (page) => page.getByText(tr.instagram.status.connected, { exact: true }).waitFor(),
  },
  {
    yuzey: 'panel',
    anahtar: 'kulup-oneriler-instagram-kopuk',
    ad: 'Etkinlik önerileri: Instagram bağlantısı koptu',
    kullanici: 'yonetici',
    rota: `/kulup/${CLUB_ID}/etkinlik-onerileri`,
    oturumDegeri: INSTAGRAM_BROKEN_SESSION_VALUE,
    hazirla: (page) => page.getByText(tr.instagram.ended.expired, { exact: true }).waitFor(),
  },
  {
    yuzey: 'panel',
    anahtar: 'genel-bakis-askida',
    ad: 'Ana sayfa: askıya alma bandı',
    kullanici: 'yonetici',
    rota: SIRKET,
    oturumDegeri: SUSPENDED_COMPANY_SESSION_VALUE,
    hazirla: (page) => page.getByText(tr.org.shell.statuses.suspended, { exact: true }).waitFor(),
  },
  {
    yuzey: 'panel',
    anahtar: 'erisim-verenler-askida',
    ad: 'Erişim verenler (askıdaki şirket)',
    kullanici: 'yonetici',
    rota: `${SIRKET}/kesif/erisim-verenler`,
    oturumDegeri: SUSPENDED_COMPANY_SESSION_VALUE,
    hazirla: (page) =>
      page.getByText(tr.org.forbidden.studentDataSuspended, { exact: true }).waitFor(),
  },
  {
    yuzey: 'panel',
    anahtar: 'genel-bakis-tanim',
    ad: 'Ana sayfa: ölçü tanımı açık',
    kullanici: 'yonetici',
    rota: SIRKET,
    hazirla: async (page) => {
      const { ad, tanim, tanimDugme } = tr.company.insights.olcum;
      const olcu = 'contact_acceptance_rate';
      // Aynı tanım İletişim talepleri kartında da yazılı: ölçünün kendi bölgesine daralt.
      const kutu = page.getByRole('region', { name: ad[olcu], exact: true });
      await kutu.getByLabel(tanimDugme.replace('{ad}', ad[olcu]), { exact: true }).click();
      await kutu.getByText(tanim[olcu], { exact: true }).waitFor();
    },
  },
  {
    yuzey: 'panel',
    anahtar: 'sepet-dolu',
    ad: 'Sepet: iki kalem, tutar önizlemesi',
    kullanici: 'yonetici',
    rota: `${SIRKET}/sepet`,
    oturumDegeri: SHOTS_SESSION_VALUE,
    hazirla: sepetiDoldur,
  },
  {
    yuzey: 'panel',
    anahtar: 'kesif-sonuc',
    ad: 'Keşif: sonuç kartları',
    kullanici: 'yonetici',
    rota: `${SIRKET}/kesif`,
    hazirla: async (page) => {
      await page
        .getByRole('main')
        .getByRole('button', { name: tr.discovery.search.submit, exact: true })
        .click();
      await page.getByText(DISCOVERY_DEPARTMENT).first().waitFor();
    },
  },
  {
    yuzey: 'panel',
    anahtar: 'mesajlar-konusma',
    ad: 'Mesajlar: açık konuşma',
    kullanici: 'yonetici',
    rota: `${SIRKET}/konusmalar/${CONVERSATION_ID}`,
  },
  {
    yuzey: 'panel',
    anahtar: 'siparis-siradaki',
    ad: 'Sipariş: "Sıradaki adım" kartı (teslim onayı)',
    kullanici: 'yonetici',
    rota: `${SIRKET}/siparisler/${COMPANY_ID}`,
    oturumDegeri: SHOTS_SESSION_VALUE,
    hazirla: (page) =>
      page.getByText(tr.purchases.order.next.label, { exact: true }).first().waitFor(),
  },
  {
    yuzey: 'panel',
    anahtar: 'ayarlar-sektor',
    ad: 'Ayarlar: sektör seçici açık',
    kullanici: 'yonetici',
    rota: `${SIRKET}/profil`,
    hazirla: (page) => seciciyiAc(page, tr.company.details.sector),
  },
  {
    yuzey: 'panel',
    anahtar: 'form-hatali-onay-kutusu',
    ad: 'Dışa aktarma: boş gönderim (hatalı onay kutuları, işaretli radyo)',
    kullanici: 'yonetici',
    rota: fillPattern('/kulup/[org]/etkinlikler/[etkinlik]/disa-aktarma', routeParam),
    hazirla: (page) => hataliGonder(page, tr.eventsManage.exports.submit),
  },
  {
    yuzey: 'panel',
    anahtar: 'form-hatali-radyo',
    ad: 'Yönetim: kuruluş moderasyonu, boş gönderim (hatalı radyo grubu)',
    kullanici: 'yonetici',
    rota: `/admin/kuruluslar/${COMPANY_ID}`,
    hazirla: (page) => hataliGonder(page, tr.admin.moderation.org.submit),
  },
  {
    yuzey: 'panel',
    anahtar: 'form-devre-disi-onay-kutusu',
    ad: 'Duyuru yaz: herkese açık duyuruda bildirim adımı (devre dışı onay kutuları)',
    kullanici: 'yonetici',
    rota: `${SIRKET}/duyurular/hedefli`,
    hazirla: async (page) => {
      const { fields, next, reaches, push } = tr.company.compose;
      const { text } = tr.postsManage.form.kinds;
      await page.getByRole('radio', { name: text, exact: true }).check();
      await page.getByLabel(fields.title, { exact: true }).fill('Yaz stajı');
      await page.getByRole('button', { name: next.audience, exact: true }).click();
      await page.getByRole('radio', { name: reaches.public, exact: true }).check();
      await page.getByRole('button', { name: next.notify, exact: true }).click();
      await page.getByRole('checkbox', { name: push, exact: true, disabled: true }).waitFor();
    },
  },
  {
    yuzey: 'panel',
    anahtar: 'kurum-admin-kurulus-askiya-al',
    ad: 'Yönetim: kuruluşu askıya alma formu',
    kullanici: 'yonetici',
    rota: `/admin/kuruluslar/${COMPANY_ID}`,
    hazirla: async (page) => {
      const { suspend, orgReason } = tr.admin.orgs.actions;
      await page.getByRole('button', { name: suspend, exact: true }).click();
      await page.getByRole('textbox', { name: orgReason, exact: true }).waitFor();
    },
  },
  {
    yuzey: 'panel',
    anahtar: 'kurum-admin-toplama-cikis-ekle',
    ad: 'Yönetim: hesabı okumayı durdur formu',
    kullanici: 'yonetici',
    rota: '/admin/toplama/cikislar',
    hazirla: async (page) => {
      const { title } = tr.admin.ingest.optOut;
      await page.getByRole('button', { name: title, exact: true }).click();
      await page.getByRole('dialog', { name: title, exact: true }).waitFor();
    },
  },
  {
    yuzey: 'panel',
    anahtar: 'kurum-admin-toplama-eslemeler-reddedilen',
    ad: 'Yönetim: reddedilen hesap eşlemeleri',
    kullanici: 'yonetici',
    rota: '/admin/toplama/eslemeler?durum=refused',
  },
  {
    yuzey: 'panel',
    anahtar: 'kurum-admin-toplama-csv',
    ad: 'Yönetim: sosyal hesapları CSV ile içe aktarma formu',
    kullanici: 'yonetici',
    rota: '/admin/toplama/eslemeler',
    hazirla: async (page) => {
      const { title } = tr.admin.ingest.import;
      await page.getByRole('button', { name: title, exact: true }).click();
      await page.getByRole('dialog', { name: title, exact: true }).waitFor();
    },
  },
];

export const ESLEMLER: Readonly<Record<Yuzey, Readonly<Record<string, Eslem>>>> = {
  site: SITE,
  panel: PANEL,
};

/**
 * Çekilen genişlik ve temalar. Karanlık, hedefi olan genişliklerde (site 1280 ve 360, panel 1280); panelin 360 px'i
 * hedefsizdir, yalnız beyaz (WEB-140).
 */
export const CEKIMLER: Readonly<
  Record<Yuzey, readonly { genislik: number; temalar: readonly Tema[] }[]>
> = {
  site: [
    { genislik: 1280, temalar: ['beyaz', 'gece'] },
    { genislik: 360, temalar: ['beyaz', 'gece'] },
  ],
  panel: [
    { genislik: 1280, temalar: ['beyaz', 'gece'] },
    { genislik: 360, temalar: ['beyaz'] },
  ],
};
/** Görüntü penceresinin yüksekliği (tam sayfa çekilir; yalnız ilk düzeni etkiler). */
export const YUKSEKLIK: Readonly<Record<number, number>> = { 1280: 800, 360: 740 };

/** Yalnız ürün öncelikleri çekilir; "Faz 2" ekranları atlanır. */
const ONCELIKLER = new Set(['P0', 'P1', 'P2']);

export type Ekran = {
  yuzey: Yuzey;
  anahtar: string;
  ad: string;
  oncelik: string;
  kullanici: Kullanici;
  /** Çekilecek rota; yoksa `atla` gerekçesi. */
  rota?: string;
  atla?: string;
  not?: string;
  /** Çekimden önce sayfayı istenen hâle getirir (`EK`). */
  hazirla?: (page: Page) => Promise<void>;
  /** Varsayılan sahte oturum yerine taklidin tanıdığı değer (`e2e/fixtures.ts`). */
  oturumDegeri?: string;
  /** Hedef görüntülerin mutlak yolları (`<ekran>--<tema>-<genişlik>.jpg`). */
  hedefler: string[];
};

type JsonEkran = {
  anahtar: string;
  ad: string;
  oncelik?: string;
  goruntuler?: string[];
};

function tasarimEkranlari(kok: string, yuzey: Yuzey): JsonEkran[] {
  const dosya = path.join(kok, 'teslim', yuzey, 'ekranlar.json');
  return (JSON.parse(readFileSync(dosya, 'utf8')) as { ekranlar: JsonEkran[] }).ekranlar;
}

/**
 * Ekran listesi. Tasarım kökü verilirse ekranlar, öncelikleri ve hedef görüntüleri `teslim/<yüzey>/ekranlar.json`'dan
 * (eşlemesiz ekran da listede, atlanır); verilmezse eşlemenin kendisinden, hedefsiz. Ardından her iki durumda hedefsiz
 * ekranlar (`EK`, `KURUM`).
 */
export function ekranlariYukle(kok: string | undefined): Ekran[] {
  const kurum = KURUM.map((desen): Ekran => ({
    yuzey: 'panel',
    anahtar: `kurum-${desen.replace(/[[\]]/g, '').split('/').filter(Boolean).join('-')}`,
    ad: desen,
    oncelik: 'kurum',
    kullanici: 'yonetici',
    rota: fillPattern(desen, routeParam),
    hedefler: [],
  }));
  const ek = EK.map((e): Ekran => ({ ...e, oncelik: 'ek', hedefler: [] }));
  const tasarim = (['site', 'panel'] as const).flatMap((yuzey) => {
    const eslemler = ESLEMLER[yuzey];
    const ekranlar = kok
      ? tasarimEkranlari(kok, yuzey)
      : Object.keys(eslemler).map((anahtar): JsonEkran => ({ anahtar, ad: anahtar }));
    return ekranlar.map((e): Ekran => {
      const eslem = eslemler[e.anahtar];
      const oturumlu = eslem && 'rota' in eslem && eslem.oturum;
      const ortak = {
        yuzey,
        anahtar: e.anahtar,
        ad: e.ad,
        oncelik: e.oncelik ?? 'bilinmiyor',
        kullanici: yuzey === 'panel' ? 'yonetici' : oturumlu ? 'ogrenci' : 'anonim',
        hedefler: (e.goruntuler ?? []).map((g) => path.join(kok ?? '', g)),
      } satisfies Ekran;
      if (e.oncelik && !ONCELIKLER.has(e.oncelik)) {
        return { ...ortak, atla: `öncelik ${e.oncelik}: çekilmez` };
      }
      if (!eslem) return { ...ortak, atla: 'rota yok: e2e-shots/ekranlar.ts eşlemesi eksik' };
      if ('rotaYok' in eslem) return { ...ortak, atla: `rota yok: ${eslem.rotaYok}` };
      return { ...ortak, rota: eslem.rota, not: eslem.not };
    });
  });
  return [...tasarim, ...ek, ...kurum];
}

/**
 * Tasarım deposunun kökü: yalnız `KORO_DESIGN_DIR` (verilip bulunamazsa hata). Değişken yoksa ya da boşsa (CI)
 * `undefined`: ekranlar hedefsiz çekilir.
 */
export function tasarimKoku(): string | undefined {
  const kok = process.env.KORO_DESIGN_DIR;
  if (!kok) return undefined;
  if (!existsSync(path.join(kok, 'teslim'))) {
    throw new Error(`KORO_DESIGN_DIR içinde teslim/ yok: ${kok}`);
  }
  return kok;
}

/** Çıktı klasörü: `KORO_SHOTS_DIR` ya da git'e girmeyen `test-results/ekran-goruntuleri`. */
export const ciktiKlasoru = (): string =>
  process.env.KORO_SHOTS_DIR ?? path.resolve('test-results/ekran-goruntuleri');

/** Hedefle aynı kök ad: `<ekran>--<tema>-<genişlik>`. */
export function gorselAdi(anahtar: string, tema: Tema, genislik: number): string {
  return `${anahtar}--${tema}-${genislik}`;
}
