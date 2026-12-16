import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import type { Page } from '@playwright/test';

import { fillPattern, listRoutes, routeParam, SIGNED_OUT_GROUPS } from '../e2e/routes';
import { test } from '../e2e/test';

/**
 * 360 px düzen denetimi (WEB-123): rota envanterindeki **her sayfa** (`e2e/routes.ts`, e2e erişilebilirlik testiyle
 * aynı liste ve parametreler) 360×740'ta, beyaz temada açılır; görüntü çekilmez, ölçülür ve `denetim.json`'a yazılır
 * (`KORO_SHOTS_DIR`; her sayfadan sonra güncellenir, koşu yarıda kesilse de üretilenler kayıtlı):
 *   - `belgeTasmasi`: `scrollWidth - 360` (> 0 → sayfa yatay kayar; e2e bunu zaten kırar);
 *   - `tasanlar`: ekranın dışına çıkan en dış öğeler (yatay kaydırma kutusu, `sr-only` ve sabit konumlu katman hariç):
 *     kesen bir üst öğe (`overflow: hidden`) sayfayı kaydırmasa da içerik görünmez;
 *   - `sigmayanlar`: tek satıra zorlanmış (`white-space: nowrap`) ve kutusuna sığmayan öğe (uzun metinli düğme; `…`
 *     ile kısaltılan `truncate` hariç);
 *   - `basliklar`: taban başlık kuralının (`globals.css` `@layer base` `h1–h3`) yazı boyunu ya da ağırlığını
 *     değiştirdiği başlıklar: kural CSSOM'dan silinip yeniden ölçülür, fark yazılır (sınıfla boyutlanan başlıkta fark
 *     yoktur). Önceki koşuyla karşılaştırma ve sınıfsız başlıkların gözden geçirilmesi için;
 *   - `sinifsiz` (WEB-124): taban katmanın sınıfsız öğe kurallarının (`a`, `button`, `main` içi liste, form denetimi)
 *     uygulandığı görünür öğeler, tür başına; taban görünümün nerelere dokunduğunu görmek için.
 * Ayrı çalıştırma: `npm run shots -- denetim`; yalnız ekran görüntüleri: `npm run shots -- ekranlar`.
 */
const CIKTI =
  process.env.KORO_SHOTS_DIR ??
  '/Users/yusssss/Projects/koro-files/output/tasarim-karsilastirma/koro-web';
const DOSYA = path.join(CIKTI, 'denetim.json');
const GENISLIK = 360;

type Olcum = {
  belgeTasmasi: number;
  tasanlar: string[];
  sigmayanlar: string[];
  basliklar: string[];
  silinenKural: number;
  sinifsiz: Partial<Record<SinifsizTur, string[]>>;
};
type SinifsizTur = 'baglanti' | 'dugme' | 'liste' | 'denetim';
type Kayit = { rota: string; desen: string; durum: 'ok' | 'hata'; mesaj?: string } & Partial<Olcum>;

const ROTALAR = listRoutes().map((r) => ({ ...r, yol: fillPattern(r.pattern, routeParam) }));

function yaz(kayit: Kayit) {
  mkdirSync(CIKTI, { recursive: true });
  const onceki: Kayit[] = existsSync(DOSYA)
    ? (JSON.parse(readFileSync(DOSYA, 'utf8')) as { sayfalar: Kayit[] }).sayfalar
    : [];
  const harita = new Map(onceki.map((k) => [k.desen, k]));
  harita.set(kayit.desen, kayit);
  const sira = ROTALAR.map((r) => r.pattern);
  const sayfalar = [...harita.values()].sort(
    (a, b) => sira.indexOf(a.desen) - sira.indexOf(b.desen),
  );
  const govde = {
    uretildi: new Date().toISOString(),
    genislik: GENISLIK,
    ozet: {
      sayfa: sayfalar.length,
      hata: sayfalar.filter((k) => k.durum === 'hata').length,
      belgeTasmasi: sayfalar.filter((k) => (k.belgeTasmasi ?? 0) > 0).map((k) => k.rota),
      tasan: sayfalar.filter((k) => (k.tasanlar?.length ?? 0) > 0).map((k) => k.rota),
      sigmayan: sayfalar.filter((k) => (k.sigmayanlar?.length ?? 0) > 0).map((k) => k.rota),
      baslik: sayfalar.filter((k) => (k.basliklar?.length ?? 0) > 0).map((k) => k.rota),
      sinifsiz: Object.fromEntries(
        (['baglanti', 'dugme', 'liste', 'denetim'] as const).map((tur) => [
          tur,
          sayfalar.filter((k) => (k.sinifsiz?.[tur]?.length ?? 0) > 0).map((k) => k.rota),
        ]),
      ),
    },
    sayfalar,
  };
  writeFileSync(`${DOSYA}.tmp`, `${JSON.stringify(govde, null, 2)}\n`);
  renameSync(`${DOSYA}.tmp`, DOSYA);
}

/** Tarayıcıda çalışır: yukarıdaki ölçümler (`page.evaluate` işlevi kendi içinde kapalı olmalı). */
function olc(genislik: number): Olcum {
  const ad = (el: Element) => {
    const sinif = typeof el.className === 'string' ? el.className.trim().split(/\s+/) : [];
    const metin = (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 50);
    return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${sinif.length ? `.${sinif.slice(0, 4).join('.')}` : ''} "${metin}"`;
  };
  const kaydirir = (s: CSSStyleDeclaration) => /auto|scroll/.test(s.overflowX);
  const gizli = (el: Element, r: DOMRect, s: CSSStyleDeclaration) =>
    r.width <= 1 ||
    r.height <= 1 ||
    s.visibility === 'hidden' ||
    s.position === 'fixed' ||
    el.closest('[aria-hidden="true"], [hidden], .sr-only, [data-state="closed"]') !== null;

  const tasanlar: string[] = [];
  const sigmayanlar: string[] = [];
  const isaretli = new Set<Element>();
  for (const el of Array.from(document.body.querySelectorAll('*'))) {
    if (el instanceof SVGElement && !(el instanceof SVGSVGElement)) continue;
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (gizli(el, r, s)) continue;
    let ata = el.parentElement;
    let kaydirmada = false;
    let isaretliAta = false;
    while (ata && ata !== document.body) {
      if (isaretli.has(ata)) isaretliAta = true;
      if (kaydirir(getComputedStyle(ata))) kaydirmada = true;
      ata = ata.parentElement;
    }
    if (!kaydirmada && !isaretliAta && (r.right > genislik + 1 || r.left < -1)) {
      isaretli.add(el);
      tasanlar.push(`${ad(el)} [${Math.round(r.left)}…${Math.round(r.right)}]`);
    }
    if (
      /nowrap|pre/.test(s.whiteSpace) &&
      s.textOverflow !== 'ellipsis' &&
      !kaydirir(s) &&
      el.scrollWidth > el.clientWidth + 1 &&
      el.clientWidth > 0
    ) {
      sigmayanlar.push(`${ad(el)} [${el.clientWidth} < ${el.scrollWidth}]`);
    }
  }

  const basliklar = Array.from(document.querySelectorAll('h1, h2, h3'));
  const once = basliklar.map((h) => {
    const s = getComputedStyle(h);
    return { boy: s.fontSize, agirlik: s.fontWeight };
  });
  // Taban başlık kurallarını (`@layer base` içindeki `h1`…`[data-density='panel'] h3`) sil, yeniden ölç.
  const desen = /^(\[data-density="panel"\] )?h[1-3]$/;
  let silinenKural = 0;
  const gez = (liste: CSSRuleList, katmanda: boolean) => {
    for (let i = liste.length - 1; i >= 0; i -= 1) {
      const kural = liste[i]!;
      if (kural instanceof CSSStyleRule && katmanda && desen.test(kural.selectorText)) {
        ((kural.parentRule as CSSGroupingRule | null) ?? kural.parentStyleSheet)!.deleteRule(i);
        silinenKural += 1;
      } else if (kural instanceof CSSLayerBlockRule) {
        gez(kural.cssRules, katmanda || kural.name === 'base');
      } else if (kural instanceof CSSGroupingRule) {
        gez(kural.cssRules, katmanda);
      }
    }
  };
  for (const sayfa of Array.from(document.styleSheets)) {
    try {
      gez(sayfa.cssRules, false);
    } catch {
      // başka origin'in stil sayfası okunamaz; uygulamanınki aynı origin
    }
  }
  const degisen: string[] = [];
  basliklar.forEach((h, i) => {
    const s = getComputedStyle(h);
    const o = once[i]!;
    if (s.fontSize !== o.boy || s.fontWeight !== o.agirlik) {
      degisen.push(`${ad(h)}: ${s.fontSize}/${s.fontWeight} → ${o.boy}/${o.agirlik}`);
    }
  });

  // Taban katmanın sınıfsız öğe seçicileri (`globals.css` `@layer base`; aynı seçiciler, `:where` olmadan).
  const turler: Record<SinifsizTur, string> = {
    baglanti: 'a:not([class])',
    dugme: 'button:not([class])',
    liste: 'main ul:not([class], nav ul), main ol:not([class], nav ol)',
    denetim:
      "input:not([type='checkbox'], [type='radio'], [type='file'], [type='hidden'], [class]), select:not([class]), textarea:not([class])",
  };
  const sinifsiz: Olcum['sinifsiz'] = {};
  for (const [tur, secici] of Object.entries(turler) as [SinifsizTur, string][]) {
    const bulunan = Array.from(document.querySelectorAll(secici))
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      })
      .map((el) => ad(el));
    if (bulunan.length > 0) sinifsiz[tur] = bulunan;
  }

  return {
    belgeTasmasi: document.documentElement.scrollWidth - genislik,
    tasanlar,
    sigmayanlar,
    basliklar: degisen,
    silinenKural,
    sinifsiz,
  };
}

async function denetle(page: Page, yol: string): Promise<Olcum> {
  await page.setViewportSize({ width: GENISLIK, height: 740 });
  await page.goto(yol, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  return page.evaluate(olc, GENISLIK);
}

for (const oturumlu of [false, true]) {
  test.describe(oturumlu ? 'denetim: oturumlu' : 'denetim: oturumsuz', () => {
    test.use({ signedIn: oturumlu });
    for (const rota of ROTALAR.filter((r) => SIGNED_OUT_GROUPS.includes(r.group) !== oturumlu)) {
      test(`${rota.pattern} (${rota.group})`, async ({ page }) => {
        const kayit: Kayit = { rota: rota.yol, desen: rota.pattern, durum: 'ok' };
        try {
          Object.assign(kayit, await denetle(page, rota.yol));
          const varilan = new URL(page.url()).pathname;
          if (varilan !== rota.yol.split('?')[0]) {
            kayit.durum = 'hata';
            kayit.mesaj = `yönlendirildi: ${varilan}`;
          }
        } catch (error) {
          kayit.durum = 'hata';
          kayit.mesaj = error instanceof Error ? error.message.split('\n')[0] : String(error);
        }
        yaz(kayit);
        const say = (l?: string[]) => l?.length ?? 0;
        console.log(
          `[denetim] ${rota.yol}: taşma ${kayit.belgeTasmasi ?? '-'}, taşan ${say(kayit.tasanlar)}, sığmayan ${say(kayit.sigmayanlar)}, başlık ${say(kayit.basliklar)}, sınıfsız ${Object.values(kayit.sinifsiz ?? {}).flat().length}${kayit.mesaj ? ` (${kayit.mesaj})` : ''}`,
        );
      });
    }
  });
}
