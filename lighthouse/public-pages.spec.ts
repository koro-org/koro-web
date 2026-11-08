import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';

import { test } from '@playwright/test';

import { CLUB_SLUG, EVENT_ID, EVENT_SLUG } from '../e2e/fixtures';

/**
 * Ana public sayfaların mobil Lighthouse ölçümü (WEB-080). Sürüm sabit, `npx` ile (bağımlılık eklenmez); ayar ve
 * eşikler `lighthouserc.json`, rapor `lighthouse-report/` (CI'da artifact). Eşik ilk sürümde uyarıdır: ölçüm
 * sahte API'yle ve paylaşımlı makinede, kabul listesindeki yeri açık (E-3; DECISIONS-LOG WEB-080).
 *
 * Dil (WEB-082): Türkçe varsayılan dil öneksizdir; next-intl çerezsiz istekte `Accept-Language`'a bakar. Başsız
 * Chrome `--lang`'ı yok saydı (Accept-Language en-US → beş sayfa da `/en`'e yönlendi), bu yüzden başlık
 * `lighthouserc.json` `extraHeaders` ile gönderilir (e2e'nin `locale: 'tr-TR'`'si gibi). Ölçülen son adres
 * istenen yoldan farklıysa (dil ya da başka yönlendirme) test düşer: yanlış sayfanın skoru raporlanmaz.
 */
const LHCI = '@lhci/cli@0.15.1';
const OUTPUT_DIR = 'lighthouse-report';
const PAGES = [
  '/',
  '/etkinlikler',
  '/kulupler',
  `/etkinlikler/${EVENT_ID}-${EVENT_SLUG}`,
  `/kulupler/${CLUB_SLUG}`,
];
const CATEGORIES = ['performance', 'accessibility', 'best-practices', 'seo'] as const;

type ManifestEntry = {
  url: string;
  isRepresentativeRun: boolean;
  jsonPath: string;
  summary: Partial<Record<(typeof CATEGORIES)[number], number>>;
};

test('public sayfalar: mobil Lighthouse', async ({ baseURL }) => {
  try {
    execFileSync(
      'npx',
      [
        '--yes',
        LHCI,
        'autorun',
        '--config=lighthouserc.json',
        ...PAGES.map((page) => `--collect.url=${baseURL}${page}`),
      ],
      { stdio: 'inherit' },
    );
  } finally {
    writeSummary();
  }
  assertNoRedirects();
});

/** Her koşu istenen yolu ölçtü mü (WEB-082: `/en` yönlendirmesi skoru yanlış sayfaya yazıyordu)? */
function assertNoRedirects(): void {
  const redirected = readManifest().flatMap((entry) => {
    const report = JSON.parse(readFileSync(entry.jsonPath, 'utf8')) as {
      requestedUrl: string;
      finalDisplayedUrl: string;
    };
    const from = new URL(report.requestedUrl).pathname;
    const to = new URL(report.finalDisplayedUrl).pathname;
    return from === to ? [] : [`${from} → ${to}`];
  });
  if (redirected.length > 0) {
    throw new Error(`Lighthouse istenen sayfayı ölçmedi:\n${[...new Set(redirected)].join('\n')}`);
  }
}

function readManifest(): ManifestEntry[] {
  const manifestPath = `${OUTPUT_DIR}/manifest.json`;
  if (!existsSync(manifestPath)) return [];
  return JSON.parse(readFileSync(manifestPath, 'utf8')) as ManifestEntry[];
}

/** Temsilî koşuların (medyan) skorlarını iş özetine yazar. */
function writeSummary(): void {
  const entries = readManifest().filter((entry) => entry.isRepresentativeRun);
  if (entries.length === 0) return;
  const score = (value: number | undefined) =>
    value === undefined ? '-' : String(Math.round(value * 100));
  const rows = entries.map(
    (entry) =>
      `| ${new URL(entry.url).pathname} | ${CATEGORIES.map((c) => score(entry.summary[c])).join(' | ')} |`,
  );
  const table = [
    '### Lighthouse (mobil, medyan koşu)',
    '',
    '| Sayfa | Performans | Erişilebilirlik | En iyi uygulamalar | SEO |',
    '| --- | --- | --- | --- | --- |',
    ...rows,
    '',
    'Eşik (uyarı): performans ≥ 80, diğerleri ≥ 90. Sahte API, paylaşımlı CI makinesi.',
    '',
  ].join('\n');
  console.log(table);
  const summaryFile = process.env.GITHUB_STEP_SUMMARY;
  if (summaryFile) appendFileSync(summaryFile, table);
}
