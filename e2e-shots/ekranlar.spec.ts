import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import type { Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import { test } from '../e2e/test';
import {
  CEKIMLER,
  ekranlariYukle,
  gorselAdi,
  tasarimKoku,
  YUKSEKLIK,
  type Ekran,
  type Tema,
} from './ekranlar';

/**
 * Tasarım karşılaştırma görüntüleri (WEB-118, WEB-140): her ekranın tam sayfa PNG'leri (genişlik ve temalar:
 * `CEKIMLER`). Ad hedef görüntüyle aynı kök (`<ekran>--<tema>-<genişlik>.png`); site ve panelde aynı anahtarlı ekran
 * olduğu için yüzey başına klasör. Her ekrandan sonra `manifest.json` güncellenir
 * (koşu yarıda kesilse de üretilenler kayıtlı); `KORO_SHOTS_ONLY_MISSING=1` (`--yalniz-eksik`) var olan görüntüyü atlar.
 * Çekilemeyen, hata/404 ekranı açan ya da yönlenen ekranın testi kırmızıdır; ötekiler sürer, özet `ozet.ts`'te.
 * Normal e2e'ye girmez: `playwright.shots.config.ts`, `npm run shots`; CI'da elle başlatılan `shots.yml`.
 */
const TASARIM = tasarimKoku('/Users/yusssss/Projects/koro-files/koro-design');
const CIKTI =
  process.env.KORO_SHOTS_DIR ??
  '/Users/yusssss/Projects/koro-files/output/tasarim-karsilastirma/koro-web';
const YALNIZ_EKSIK = process.env.KORO_SHOTS_ONLY_MISSING === '1';
const MANIFEST = path.join(CIKTI, 'manifest.json');

type Gorsel = {
  tema: Tema;
  genislik: number;
  hedef: string | null;
  /** `KORO_SHOTS_DIR`'e göreli: artifact başka makinede de okunur. */
  uretilen: string;
  durum: 'ok' | 'hata';
  mesaj?: string;
};
type Kayit = {
  yuzey: Ekran['yuzey'];
  ekran: string;
  ad: string;
  oncelik: string;
  rota: string | null;
  kullanici: Ekran['kullanici'];
  not?: string;
  durum: 'ok' | 'hata' | 'rota-yok' | 'atlandi';
  mesaj?: string;
  hedefler: string[];
  gorseller: Gorsel[];
};

const EKRANLAR = ekranlariYukle(TASARIM);

/** Manifest'teki kaydı yerinde günceller (yüzey + ekran anahtarı); sıra ekran listesinin sırası. */
function manifesteYaz(kayit: Kayit) {
  mkdirSync(CIKTI, { recursive: true });
  const onceki: Kayit[] = existsSync(MANIFEST)
    ? (JSON.parse(readFileSync(MANIFEST, 'utf8')) as { ekranlar: Kayit[] }).ekranlar
    : [];
  const anahtar = (k: Pick<Kayit, 'yuzey' | 'ekran'>) => `${k.yuzey}/${k.ekran}`;
  const harita = new Map(onceki.map((k) => [anahtar(k), k]));
  harita.set(anahtar(kayit), kayit);
  const sira = EKRANLAR.map((e) => `${e.yuzey}/${e.anahtar}`);
  const ekranlar = [...harita.values()].sort(
    (a, b) => sira.indexOf(anahtar(a)) - sira.indexOf(anahtar(b)),
  );
  const govde = {
    uretildi: new Date().toISOString(),
    tasarim: TASARIM ?? null,
    cikti: CIKTI,
    ozet: {
      ekran: ekranlar.length,
      ok: ekranlar.filter((k) => k.durum === 'ok').length,
      hata: ekranlar.filter((k) => k.durum === 'hata').length,
      atlanan: ekranlar.filter((k) => k.durum === 'rota-yok' || k.durum === 'atlandi').length,
      gorsel: ekranlar.flatMap((k) => k.gorseller).filter((g) => g.durum === 'ok').length,
    },
    ekranlar,
  };
  // Yarıda kesilen yazım manifest'i bozmasın: geçici dosya + yeniden adlandırma.
  writeFileSync(`${MANIFEST}.tmp`, `${JSON.stringify(govde, null, 2)}\n`);
  renameSync(`${MANIFEST}.tmp`, MANIFEST);
}

/**
 * Tema `<html data-theme>` ile (uygulamada kullanıcı tema seçimi yok; token'lar `globals.css` `[data-theme]`).
 * Belge kurulur kurulmaz ve her değişiklikte yeniden yazılır: hidrasyon ya da istemci çizimi silse de kalır.
 */
function temaBetigi(tema: Tema) {
  const yaz = () => {
    const kok = document.documentElement;
    if (kok && kok.dataset.theme !== tema) kok.dataset.theme = tema;
  };
  yaz();
  document.addEventListener('readystatechange', yaz);
  const izle = () =>
    new MutationObserver(yaz).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
  if (document.documentElement) izle();
  else document.addEventListener('DOMContentLoaded', izle, { once: true });
}

/** Tembel görseller ve görünürlükle açılan bölümler için sayfayı sona dek kaydırır, başa döner. */
async function sayfayiGez(page: Page) {
  await page.evaluate(async () => {
    const adim = Math.max(200, Math.floor(window.innerHeight * 0.8));
    for (let y = 0; y < document.documentElement.scrollHeight; y += adim) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 50));
    }
    window.scrollTo(0, 0);
  });
}

/** Ağ sakinleşmezse (ör. yoklayan sayfa) beklemeyi bırakır: ekran yine çekilir. */
const agiBekle = (page: Page) =>
  page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => undefined);

/** İstenen ekran yerine açılan hata ekranları (durum kodu akışta 200 kalabilir). */
const HATA_BASLIKLARI: readonly string[] = [
  tr.errorPages.notFound.title,
  tr.errorPages.error.title,
  tr.errorPages.forbidden.title,
];

async function cek(page: Page, ekran: Ekran, tema: Tema, genislik: number, dosya: string) {
  await page.setViewportSize({ width: genislik, height: YUKSEKLIK[genislik] ?? 800 });
  await page.emulateMedia({
    colorScheme: tema === 'gece' ? 'dark' : 'light',
    reducedMotion: 'reduce',
  });
  await page.addInitScript(temaBetigi, tema);
  const yanit = await page.goto(ekran.rota!, { waitUntil: 'load' });
  await agiBekle(page);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await sayfayiGez(page);
  if (ekran.hazirla) await ekran.hazirla(page);
  await agiBekle(page);
  const temaVar = await page.evaluate(() => document.documentElement.dataset.theme);
  await page.screenshot({ path: dosya, fullPage: true, animations: 'disabled', caret: 'hide' });

  const uyarilar: string[] = [];
  if (temaVar !== tema) uyarilar.push(`tema uygulanmadı (${temaVar ?? 'yok'})`);
  const durum = yanit?.status() ?? 0;
  if (ekran.anahtar !== 'hata') {
    if (durum >= 400) uyarilar.push(`HTTP ${durum}`);
    const basliklar = await page.locator('h1').allTextContents();
    const hata = basliklar.map((b) => b.trim()).find((b) => HATA_BASLIKLARI.includes(b));
    if (hata) uyarilar.push(`hata ekranı: ${hata}`);
  }
  const istenen = ekran.rota!.split(/[?#]/)[0];
  const varilan = new URL(page.url()).pathname;
  if (varilan !== istenen) uyarilar.push(`yönlendirildi: ${varilan}`);
  return uyarilar;
}

// Sırayla, tek işçi (yapılandırma); bir ekranın hatası ötekileri durdurmaz (seri kip yok).
for (const ekran of EKRANLAR) {
  test.describe(`${ekran.yuzey}/${ekran.anahtar}`, () => {
    test.use({ signedIn: ekran.kullanici !== 'anonim' });

    test(`${ekran.ad} (${ekran.rota ?? 'atlandı'})`, async ({ context }) => {
      if (ekran.oturumDegeri) {
        await context.setExtraHTTPHeaders({
          cookie: `__Host-koro_session=${ekran.oturumDegeri}`,
        });
      }
      const klasor = path.join(CIKTI, ekran.yuzey);
      mkdirSync(klasor, { recursive: true });
      const kayit: Kayit = {
        yuzey: ekran.yuzey,
        ekran: ekran.anahtar,
        ad: ekran.ad,
        oncelik: ekran.oncelik,
        rota: ekran.rota ?? null,
        kullanici: ekran.kullanici,
        not: ekran.not,
        durum: 'ok',
        hedefler: ekran.hedefler,
        gorseller: [],
      };
      if (!ekran.rota) {
        kayit.durum = ekran.atla?.startsWith('rota yok') ? 'rota-yok' : 'atlandi';
        kayit.mesaj = ekran.atla;
        manifesteYaz(kayit);
        test.skip(true, ekran.atla);
        return;
      }

      for (const { genislik, temalar } of CEKIMLER[ekran.yuzey]) {
        for (const tema of temalar) {
          const ad = gorselAdi(ekran.anahtar, tema, genislik);
          const dosya = path.join(klasor, `${ad}.png`);
          const hedef = ekran.hedefler.find((h) => path.parse(h).name === ad) ?? null;
          const gorsel: Gorsel = {
            tema,
            genislik,
            hedef,
            uretilen: path.relative(CIKTI, dosya),
            durum: 'ok',
          };
          if (YALNIZ_EKSIK && existsSync(dosya)) {
            kayit.gorseller.push({ ...gorsel, mesaj: 'önceki koşudan' });
            continue;
          }
          // Her görüntü temiz sekmede: tema betiği ve görüntü boyutu birbirine karışmasın.
          const page = await context.newPage();
          try {
            const uyarilar = await cek(page, ekran, tema, genislik, dosya);
            if (uyarilar.length > 0) {
              gorsel.durum = 'hata';
              gorsel.mesaj = uyarilar.join('; ');
            }
          } catch (error) {
            gorsel.durum = 'hata';
            gorsel.mesaj = error instanceof Error ? error.message.split('\n')[0] : String(error);
          } finally {
            await page.close();
          }
          kayit.gorseller.push(gorsel);
        }
      }
      const hatalar = kayit.gorseller.filter((g) => g.durum === 'hata');
      if (hatalar.length > 0) {
        kayit.durum = 'hata';
        kayit.mesaj = hatalar.map((g) => `${g.tema}-${g.genislik}: ${g.mesaj}`).join(' | ');
      }
      manifesteYaz(kayit);
      console.log(
        `[shots] ${ekran.yuzey}/${ekran.anahtar}: ${kayit.durum}${kayit.mesaj ? ` (${kayit.mesaj})` : ''}`,
      );
      // Kayıt ve öteki görüntüler yazıldıktan sonra: ekran kırmızı, koşu sürer.
      if (kayit.durum === 'hata') throw new Error(kayit.mesaj);
    });
  });
}
