import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import tr from '@/messages/tr.json';

/**
 * KVKK/DPO ve talent denetçisi bölümünün kuralları (WEB-018; kaynak taraması, `admin/kvkk.test.ts` genel kurallarına
 * ek). Kapsam `features/admin/{privacy,talent}/**` ve `app/[locale]/(admin)/admin/{kvkk,talent}/**`:
 * - Talent okumaları (öznenin kimliği, rapor, dağılım, yapılandırma) ve gerekçesi yalnız bileşen belleğinde:
 *   yönlendirici/URL API'si yok; uçların adres yardımcıları kullanılmaz (sunucuda yalnız gerekçesiz durum yoklaması).
 * - Talent uçları yalnız talent bileşenlerinden, gerekçe başlığı `talentHeaders` → `breakGlassHeaders` ile.
 * - Başvurunun dışa aktarma dosyası yalnız tıklanınca `openSignedDownload(() => adminDownloadDataExport(…, NO_STORE))`.
 * - Başvuru kuyruğunun istemci bileşeni kişi alanlarını (ad, e-posta, açıklama, yanıt) okumaz.
 * - Geri alınamaz işlemler (başvuruyu tamamla/reddet, metin yayımla/emekli et, saklama politikası, ihlal kapatma,
 *   talent yapılandırma sürümü) `AcknowledgeGate` arkasında; kullanım koşulları yayın uyarısı kabul kapısını ve
 *   bildirimi açıkça söyler (BE-124).
 */
const src = fileURLToPath(new URL('../../..', import.meta.url));

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'generated' ? [] : sources(path);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const read = (path: string) => ({ path: relative(src, path), text: readFileSync(path, 'utf8') });
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const scope = [
  'features/admin/privacy',
  'features/admin/talent',
  'app/[locale]/(admin)/admin/kvkk',
  'app/[locale]/(admin)/admin/talent',
];
const files = scope.flatMap((dir) => sources(join(src, dir))).map(read);
const everywhere = sources(src).map(read);

const file = (path: string) => {
  const found = files.find((f) => f.path === path);
  expect(found, path).toBeDefined();
  return code(found!.text);
};

describe('KVKK/DPO: kişisel veri ve talent yalnız bellekte', () => {
  it('kapsam dolu; "use cache" ve Orval hook’u yok', () => {
    expect(files.length).toBeGreaterThan(30);
    const directive = /^\s*['"]use cache(?::\s*[\w-]+)?['"];?\s*$/m;
    const hook =
      /import\s*(type\s*)?{[^}]*\buse[A-Z]\w*[^}]*}\s*from\s*['"]@\/lib\/api\/generated\/endpoints\//;
    expect(
      files.filter(({ text }) => directive.test(text) || hook.test(text)).map((f) => f.path),
    ).toEqual([]);
  });

  it('talent bileşenleri yönlendirici/URL kullanmaz', () => {
    const talent = files.filter(({ path }) => path.startsWith('features/admin/talent/components/'));
    expect(talent.length).toBeGreaterThanOrEqual(5);
    for (const { path, text } of talent) {
      expect(code(text), path).not.toMatch(
        /\buseRouter\b|\buseSearchParams\b|\bhistory\.|\blocation\.|URLSearchParams|router\.(push|replace)|\bLink\b/,
      );
    }
  });

  it('talent uçlarının adres yardımcıları kullanılmaz (yalnız durum yoklaması)', () => {
    const helpers =
      /\bget(GetTalentReport|GetTalentDistribution|CreateTalentNeutralization|LiftTalentNeutralization|ReverseTalentPointEvent|CreateTalentConfigVersion)Url\b/;
    expect(everywhere.filter(({ text }) => helpers.test(code(text))).map((f) => f.path)).toEqual(
      [],
    );
    expect(
      everywhere
        .filter(({ text }) => /\bgetGetTalentConfigUrl\b/.test(code(text)))
        .map((f) => f.path),
    ).toEqual(['features/admin/talent/server/state.ts']);
  });

  it('talent uçları yalnız talent bileşenlerinden çağrılır', () => {
    const calls =
      /\b(getTalentReport|getTalentDistribution|getTalentConfig|createTalentNeutralization|liftTalentNeutralization|reverseTalentPointEvent|createTalentConfigVersion)\(/;
    const callers = everywhere.filter(({ text }) => calls.test(code(text))).map((f) => f.path);
    expect(callers.length).toBeGreaterThan(0);
    expect(callers.filter((p) => !p.startsWith('features/admin/talent/components/'))).toEqual([]);
    expect(file('features/admin/talent/model.ts')).toMatch(/breakGlassHeaders\(\{ reason \}\)/);
  });

  it('dışa aktarma dosyası yalnız tıklanınca, önbelleksiz', () => {
    const calls = everywhere.filter(({ text }) => /\badminDownloadDataExport\(/.test(code(text)));
    expect(calls.map((f) => f.path)).toEqual([
      'features/admin/privacy/dsr/components/dsr-actions.tsx',
    ]);
    const text = code(calls[0]!.text);
    expect(text.match(/\badminDownloadDataExport\(/g)).toHaveLength(1);
    expect(text).toMatch(/openSignedDownload\(\(\) => adminDownloadDataExport\([^)]*NO_STORE\)\)/);
  });

  it('kuyruk bileşeni kişi alanlarını okumaz; sayfa satıra indirger', () => {
    const queue = file('features/admin/privacy/dsr/components/dsr-queue.tsx');
    expect(queue).not.toMatch(/requester_name|requester_email|\.details\b|response_summary/);
    expect(queue).toMatch(/\.map\(toQueueRow\)/);
    expect(file('app/[locale]/(admin)/admin/kvkk/basvurular/page.tsx')).toMatch(
      /first\.items\.map\(toQueueRow\)/,
    );
  });

  it('kayıt formu yalnız başvurunun kimliğiyle yönlenir (kişi bilgisi adrese girmez)', () => {
    const create = file('features/admin/privacy/dsr/components/dsr-create-form.tsx');
    expect(create.match(/router\.push\(/g)).toHaveLength(1);
    expect(create).toMatch(/router\.push\(ADMIN_PATHS\.dataRequest\(dsr\.dsr_id\)\)/);
  });

  it('geri alınamaz işlemler açık onay kapısının arkasında', () => {
    for (const path of [
      'features/admin/privacy/dsr/components/dsr-actions.tsx',
      'features/admin/privacy/notices/components/notice-transition.tsx',
      'features/admin/privacy/retention/components/retention-policies.tsx',
      'features/admin/privacy/breaches/components/breach-forms.tsx',
      'features/admin/talent/components/talent-config.tsx',
    ]) {
      expect(file(path), path).toMatch(/<AcknowledgeGate\b/);
    }
    const dsr = file('features/admin/privacy/dsr/components/dsr-actions.tsx');
    expect(dsr.match(/<AcknowledgeGate\b/g)).toHaveLength(2);
    expect(file('features/admin/privacy/notices/components/notice-transition.tsx')).toMatch(
      /publishWarnings\.\$\{publishImpact\(notice\)\}/,
    );
  });

  it('kullanım koşulları yayın uyarısı kabul kapısını ve bildirimi söyler', () => {
    const text = tr.admin.privacy.notices.transition.publishWarnings.terms;
    expect(text).toMatch(/kabul/);
    expect(text).toMatch(/bildirim/);
    expect(text).toMatch(/e-posta/);
    expect(text).toMatch(/geri alınamaz/);
  });
});
